// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Base} from "./Base.t.sol";
import {TroveNFT} from "../src/TroveNFT.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

contract TroveNFTTest is Base {
    function test_mint() public {
        vm.prank(creator);
        uint256 id = nft.mint(seller, "ipfs://a");
        eq(id, 1);
        eq(nft.ownerOf(id), seller);
        eq(nft.ownershipVersion(id), 1);
        require(keccak256(bytes(nft.tokenURI(id))) == keccak256("ipfs://a"), "uri");
    }

    function test_metadataImmutableAcrossMints() public {
        vm.startPrank(creator);
        nft.mint(seller, "ipfs://a");
        uint256 second = nft.mint(seller, "ipfs://b");
        vm.stopPrank();
        eq(second, 2);
        require(keccak256(bytes(nft.tokenURI(1))) == keccak256("ipfs://a"), "changed");
    }

    function test_rejectUnauthorizedMint() public {
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger));
        nft.mint(stranger, "ipfs://a");
    }

    function test_rejectZeroRecipientAndEmptyURI() public {
        vm.startPrank(creator);
        vm.expectRevert(TroveNFT.ZeroRecipient.selector);
        nft.mint(address(0), "ipfs://a");
        vm.expectRevert(TroveNFT.EmptyURI.selector);
        nft.mint(seller, "");
        vm.stopPrank();
    }

    function test_versionIncreasesOnEveryTransfer() public {
        uint256 id = _mintApproved(seller);
        vm.prank(seller);
        nft.transferFrom(seller, buyer, id);
        vm.prank(buyer);
        nft.transferFrom(buyer, seller, id);
        eq(nft.ownershipVersion(id), 3);
    }

    function test_royaltyAndInterfaces() public {
        uint256 id = _mintApproved(seller);
        (address to, uint256 amount) = nft.royaltyInfo(id, 10_000);
        eq(to, creator);
        eq(amount, 500);
        require(nft.supportsInterface(0x80ac58cd), "721");
        require(nft.supportsInterface(0x2a55205a), "2981");
        require(nft.supportsInterface(0x01ffc9a7), "165");
    }

    function test_twoStepOwnership() public {
        vm.prank(creator);
        nft.transferOwnership(stranger);
        eq(nft.owner(), creator);
        vm.prank(stranger);
        nft.acceptOwnership();
        eq(nft.owner(), stranger);
    }

    function test_constructorRejectsBadInput() public {
        vm.expectRevert(abi.encodeWithSelector(TroveNFT.RoyaltyTooHigh.selector, uint96(1001)));
        new TroveNFT("a", "a", "ipfs://x", creator, 1001);
        vm.expectRevert(TroveNFT.EmptyURI.selector);
        new TroveNFT("a", "a", "", creator, 0);
    }
}
