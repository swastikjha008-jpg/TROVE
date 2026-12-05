// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Base, Vm} from "./Base.t.sol";
import {TroveNFT} from "../src/TroveNFT.sol";
import {TroveMarketplace} from "../src/TroveMarketplace.sol";

contract Handler {
    Vm internal constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    TroveMarketplace public immutable market;
    TroveNFT public immutable nft;
    address[3] public actors = [address(0x111), address(0x222), address(0x333)];
    uint256 public paid;
    uint256 public withdrawn;
    uint256 public sales;
    bool public doubleSale;
    bool public versionDecreased;
    bool public unauthorizedAdmin;
    mapping(uint256 => bool) public sold;
    mapping(uint256 => uint256) public lastVersion;

    constructor(TroveMarketplace m, TroveNFT n) {
        market = m;
        nft = n;
    }

    function init() external {
        for (uint256 i; i < actors.length; ++i) {
            nft.mint(actors[i], "ipfs://t");
            vm.prank(actors[i]);
            nft.setApprovalForAll(address(market), true);
        }
    }

    function list(uint8 token, uint96 price) external {
        uint256 id = uint256(token % 3) + 1;
        vm.prank(nft.ownerOf(id));
        try market.listNFT(address(nft), id, uint256(price) + 1) {} catch {}
    }

    function buy(uint8 actor, uint256 seed) external {
        if (market.listingCount() == 0) return;
        uint256 id = seed % market.listingCount() + 1;
        uint256 price = market.getListing(id).price;
        address who = actors[actor % 3];
        vm.deal(who, price);
        vm.prank(who);
        try market.buyNFT{value: price}(id, price) {
            if (sold[id]) doubleSale = true;
            sold[id] = true;
            paid += price;
            ++sales;
        } catch {}
        _checkVersions();
    }

    function move(uint8 token, uint8 actor) external {
        uint256 id = uint256(token % 3) + 1;
        address from = nft.ownerOf(id);
        vm.prank(from);
        nft.transferFrom(from, actors[actor % 3], id);
        vm.prank(actors[actor % 3]);
        nft.setApprovalForAll(address(market), true);
        _checkVersions();
    }

    function withdraw(uint8 actor) external {
        address who = actor % 4 == 3 ? address(0x7EA5) : actors[actor % 4];
        if (actor % 5 == 4) who = address(0xC0FFEE);
        uint256 amount = market.proceeds(who);
        vm.prank(who);
        try market.withdrawProceeds() {
            withdrawn += amount;
        } catch {}
    }

    function attackAdmin(uint16 fee) external {
        vm.prank(actors[0]);
        try market.setMarketplaceFee(fee) {
            unauthorizedAdmin = true;
        } catch {}
    }

    function _checkVersions() internal {
        for (uint256 id = 1; id <= 3; ++id) {
            uint256 v = nft.ownershipVersion(id);
            if (v < lastVersion[id]) versionDecreased = true;
            lastVersion[id] = v;
        }
    }

    function owed() external view returns (uint256 sum) {
        for (uint256 i; i < actors.length; ++i) {
            sum += market.proceeds(actors[i]);
        }
        sum += market.proceeds(address(0x7EA5)) + market.proceeds(address(0xC0FFEE));
    }
}

contract TroveMarketplaceInvariantTest is Base {
    Handler internal handler;

    function setUp() public override {
        super.setUp();
        handler = new Handler(market, nft);
        vm.prank(creator);
        nft.transferOwnership(address(handler));
        vm.prank(address(handler));
        nft.acceptOwnership();
        handler.init();
    }

    function targetContracts() public view returns (address[] memory t) {
        t = new address[](1);
        t[0] = address(handler);
    }

    function invariant_solvent() public view {
        require(address(market).balance >= market.totalProceeds(), "insolvent");
        eq(handler.owed(), market.totalProceeds());
    }

    function invariant_conservation() public view {
        eq(handler.paid(), handler.withdrawn() + market.totalProceeds());
    }

    function invariant_noDoubleSale() public view {
        require(!handler.doubleSale(), "double sale");
    }

    function invariant_noCustody() public view {
        eq(nft.balanceOf(address(market)), 0);
    }

    function invariant_adminProtected() public view {
        require(!handler.unauthorizedAdmin(), "admin");
        eq(market.marketplaceFeeBps(), 250);
    }

    function invariant_versionMonotonic() public view {
        require(!handler.versionDecreased(), "version");
    }
}
