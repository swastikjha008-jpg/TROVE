// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Base} from "./Base.t.sol";
import {TroveNFT} from "../src/TroveNFT.sol";
import {TroveMarketplace} from "../src/TroveMarketplace.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";

contract Attacker {
    TroveMarketplace internal immutable market;
    bool public reenterOnReceive;
    bool public rejectEth;
    bool public blocked;
    uint256 public targetListing;

    constructor(TroveMarketplace m) {
        market = m;
    }

    function configure(bool reenter, bool reject, uint256 listing) external {
        reenterOnReceive = reenter;
        rejectEth = reject;
        targetListing = listing;
    }

    function buy(uint256 id, uint256 price) external payable {
        market.buyNFT{value: price}(id, price);
    }

    function list(address c, uint256 tokenId, uint256 price) external returns (uint256) {
        TroveNFT(c).setApprovalForAll(address(market), true);
        return market.listNFT(c, tokenId, price);
    }

    function withdraw() external {
        market.withdrawProceeds();
    }

    function onERC721Received(address, address, uint256, bytes calldata) external returns (bytes4) {
        if (reenterOnReceive) {
            try market.buyNFT{value: 1 ether}(targetListing, 1 ether) {}
            catch {
                blocked = true;
            }
        }
        return this.onERC721Received.selector;
    }

    receive() external payable {
        require(!rejectEth, "no eth");
        if (reenterOnReceive) {
            try market.withdrawProceeds() {}
            catch {
                blocked = true;
            }
        }
    }
}

contract ForceSend {
    constructor(address payable to) payable {
        selfdestruct(to);
    }
}

contract TroveMarketplaceTest is Base {
    function test_listAndSnapshot() public {
        (uint256 tokenId, uint256 id) = _list(PRICE);
        TroveMarketplace.Listing memory l = market.getListing(id);
        require(l.active, "active");
        eq(l.seller, seller);
        eq(l.feeBps, 250);
        eq(market.activeListingId(address(nft), tokenId), id);
        eq(nft.ownerOf(tokenId), seller);
    }

    function test_rejectBadListings() public {
        uint256 tokenId = _mintApproved(seller);
        vm.prank(stranger);
        vm.expectRevert(TroveMarketplace.NotTokenOwner.selector);
        market.listNFT(address(nft), tokenId, PRICE);
        vm.startPrank(seller);
        vm.expectRevert(TroveMarketplace.ZeroPrice.selector);
        market.listNFT(address(nft), tokenId, 0);
        vm.expectRevert(TroveMarketplace.UnregisteredCollection.selector);
        market.listNFT(address(0x1234), tokenId, PRICE);
        nft.setApprovalForAll(address(market), false);
        vm.expectRevert(TroveMarketplace.NotApproved.selector);
        market.listNFT(address(nft), tokenId, PRICE);
        nft.approve(address(market), tokenId);
        uint256 id = market.listNFT(address(nft), tokenId, PRICE);
        vm.expectRevert(abi.encodeWithSelector(TroveMarketplace.AlreadyListed.selector, id));
        market.listNFT(address(nft), tokenId, PRICE);
        vm.stopPrank();
    }

    function test_updateAndCancelAuthorization() public {
        (, uint256 id) = _list(PRICE);
        vm.startPrank(stranger);
        vm.expectRevert(TroveMarketplace.NotSeller.selector);
        market.updateListingPrice(id, 2 ether);
        vm.expectRevert(TroveMarketplace.NotSeller.selector);
        market.cancelListing(id);
        vm.stopPrank();
        vm.startPrank(seller);
        vm.expectRevert(TroveMarketplace.ZeroPrice.selector);
        market.updateListingPrice(id, 0);
        market.updateListingPrice(id, 2 ether);
        eq(market.getListing(id).price, 2 ether);
        market.cancelListing(id);
        vm.stopPrank();
        vm.prank(buyer);
        vm.expectRevert(TroveMarketplace.ListingNotActive.selector);
        market.buyNFT{value: 2 ether}(id, 2 ether);
    }

    function test_purchaseAccountingAndWithdraw() public {
        (uint256 tokenId, uint256 id) = _list(PRICE);
        _buy(id, PRICE);
        eq(nft.ownerOf(tokenId), buyer);
        eq(market.proceeds(treasury), 0.025 ether);
        eq(market.proceeds(creator), 0.05 ether);
        eq(market.proceeds(seller), 0.925 ether);
        eq(market.totalProceeds(), PRICE);
        eq(address(market).balance, PRICE);
        address[3] memory who = [seller, creator, treasury];
        uint256[3] memory amounts = [uint256(0.925 ether), 0.05 ether, 0.025 ether];
        for (uint256 i; i < 3; ++i) {
            vm.prank(who[i]);
            market.withdrawProceeds();
            eq(who[i].balance, amounts[i]);
        }
        eq(address(market).balance, 0);
        vm.prank(seller);
        vm.expectRevert(TroveMarketplace.NoProceeds.selector);
        market.withdrawProceeds();
    }

    function test_rejectBadPurchases() public {
        (, uint256 id) = _list(PRICE);
        vm.prank(buyer);
        vm.expectRevert(abi.encodeWithSelector(TroveMarketplace.WrongPayment.selector, PRICE, PRICE - 1));
        market.buyNFT{value: PRICE - 1}(id, PRICE);
        vm.prank(seller);
        market.updateListingPrice(id, 2 ether);
        vm.prank(buyer);
        vm.expectRevert(abi.encodeWithSelector(TroveMarketplace.PriceMismatch.selector, PRICE, 2 ether));
        market.buyNFT{value: PRICE}(id, PRICE);
        vm.deal(seller, 2 ether);
        vm.prank(seller);
        vm.expectRevert(TroveMarketplace.SelfPurchase.selector);
        market.buyNFT{value: 2 ether}(id, 2 ether);
        _buy(id, 2 ether);
        vm.prank(buyer);
        vm.expectRevert(TroveMarketplace.ListingNotActive.selector);
        market.buyNFT{value: 2 ether}(id, 2 ether);
    }

    function test_revokedApproval() public {
        (, uint256 id) = _list(PRICE);
        vm.prank(seller);
        nft.setApprovalForAll(address(market), false);
        vm.prank(buyer);
        vm.expectRevert(TroveMarketplace.NotApproved.selector);
        market.buyNFT{value: PRICE}(id, PRICE);
        market.invalidateStaleListing(id);
        require(!market.getListing(id).active, "inactive");
    }

    function test_roundTripCannotReviveListing() public {
        (uint256 tokenId, uint256 id) = _list(PRICE);
        vm.prank(seller);
        nft.transferFrom(seller, stranger, tokenId);
        vm.prank(stranger);
        nft.transferFrom(stranger, seller, tokenId);
        vm.prank(buyer);
        vm.expectRevert(TroveMarketplace.StaleListing.selector);
        market.buyNFT{value: PRICE}(id, PRICE);
        vm.startPrank(seller);
        vm.expectRevert(TroveMarketplace.StaleListing.selector);
        market.updateListingPrice(id, 2 ether);
        uint256 next = market.listNFT(address(nft), tokenId, PRICE);
        vm.stopPrank();
        require(!market.getListing(id).active, "old inactive");
        eq(next, id + 1);
    }

    function test_invalidateRequiresStale() public {
        (, uint256 id) = _list(PRICE);
        vm.expectRevert(TroveMarketplace.ListingNotStale.selector);
        market.invalidateStaleListing(id);
    }

    function test_feeSnapshot() public {
        (, uint256 id) = _list(PRICE);
        vm.startPrank(admin);
        market.setMarketplaceFee(500);
        market.setFeeRecipient(stranger);
        vm.stopPrank();
        _buy(id, PRICE);
        eq(market.proceeds(treasury), 0.025 ether);
        eq(market.proceeds(stranger), 0);
    }

    function test_adminAuthorizationAndLimits() public {
        bytes memory err = abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger);
        vm.startPrank(stranger);
        vm.expectRevert(err);
        market.setMarketplaceFee(0);
        vm.expectRevert(err);
        market.setFeeRecipient(stranger);
        vm.expectRevert(err);
        market.pause();
        vm.expectRevert(err);
        market.unpause();
        vm.stopPrank();
        vm.startPrank(admin);
        vm.expectRevert(abi.encodeWithSelector(TroveMarketplace.FeeTooHigh.selector, uint16(501)));
        market.setMarketplaceFee(501);
        vm.expectRevert(TroveMarketplace.ZeroAddress.selector);
        market.setFeeRecipient(address(0));
        vm.expectRevert(TroveMarketplace.RenounceDisabled.selector);
        market.renounceOwnership();
        vm.stopPrank();
        vm.expectRevert(TroveMarketplace.ZeroAddress.selector);
        new TroveMarketplace(factory, address(0), admin);
    }

    function test_pause() public {
        (, uint256 first) = _list(PRICE);
        _buy(first, PRICE);
        (uint256 tokenId, uint256 id) = _list(PRICE);
        vm.prank(admin);
        market.pause();
        vm.prank(buyer);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        market.buyNFT{value: PRICE}(id, PRICE);
        vm.startPrank(seller);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        market.listNFT(address(nft), tokenId, PRICE);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        market.updateListingPrice(id, 2 ether);
        market.cancelListing(id);
        market.withdrawProceeds();
        vm.stopPrank();
        vm.prank(admin);
        market.unpause();
        require(!market.paused(), "unpaused");
    }

    function test_receiverReentrancyBlocked() public {
        Attacker a = new Attacker(market);
        vm.deal(address(a), 2 ether);
        (uint256 tokenId, uint256 id) = _list(PRICE);
        a.configure(true, false, id);
        a.buy(id, PRICE);
        require(a.blocked(), "reentry allowed");
        eq(nft.ownerOf(tokenId), address(a));
        eq(address(market).balance, PRICE);
    }

    function test_withdrawReentrancyAndRevertingRecipient() public {
        Attacker a = new Attacker(market);
        uint256 tokenId = _mintApproved(address(a));
        uint256 id = a.list(address(nft), tokenId, PRICE);
        _buy(id, PRICE);
        a.configure(false, true, 0);
        vm.expectRevert(TroveMarketplace.WithdrawFailed.selector);
        a.withdraw();
        eq(market.proceeds(address(a)), 0.925 ether);
        vm.prank(treasury);
        market.withdrawProceeds();
        a.configure(true, false, 0);
        a.withdraw();
        require(a.blocked(), "reentry allowed");
        eq(address(a).balance, 0.925 ether);
    }

    function test_forcedEthKeepsAccounting() public {
        (, uint256 id) = _list(PRICE);
        new ForceSend{value: 1 ether}(payable(address(market)));
        _buy(id, PRICE);
        eq(market.totalProceeds(), PRICE);
        require(address(market).balance >= market.totalProceeds(), "solvent");
        vm.prank(seller);
        market.withdrawProceeds();
    }
}
