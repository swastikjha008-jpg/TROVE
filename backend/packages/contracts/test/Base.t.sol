// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {TroveNFT} from "../src/TroveNFT.sol";
import {TroveCollectionFactory} from "../src/TroveCollectionFactory.sol";
import {TroveMarketplace} from "../src/TroveMarketplace.sol";

/// @dev Minimal cheatcode interface, used instead of vendoring forge-std.
interface Vm {
    function prank(address) external;
    function startPrank(address) external;
    function stopPrank() external;
    function deal(address, uint256) external;
    function expectRevert() external;
    function expectRevert(bytes4) external;
    function expectRevert(bytes calldata) external;
}

abstract contract Base {
    Vm internal constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    address internal admin = address(0xA11CE);
    address internal treasury = address(0x7EA5);
    address internal creator = address(0xC0FFEE);
    address internal seller = address(0x5E11E2);
    address internal buyer = address(0xB0B);
    address internal stranger = address(0xBAD);

    TroveCollectionFactory internal factory;
    TroveMarketplace internal market;
    TroveNFT internal nft;

    uint256 internal constant PRICE = 1 ether;

    function setUp() public virtual {
        factory = new TroveCollectionFactory();
        market = new TroveMarketplace(factory, treasury, admin);
        vm.prank(creator);
        nft = TroveNFT(factory.createCollection("Etherborn", "ETHB", "ipfs://collection", 500));
        vm.deal(buyer, 100 ether);
    }

    function _mintApproved(address to) internal returns (uint256 id) {
        vm.prank(creator);
        id = nft.mint(to, "ipfs://token");
        vm.prank(to);
        nft.setApprovalForAll(address(market), true);
    }

    function _list(uint256 price) internal returns (uint256 tokenId, uint256 listingId) {
        tokenId = _mintApproved(seller);
        vm.prank(seller);
        listingId = market.listNFT(address(nft), tokenId, price);
    }

    function _buy(uint256 listingId, uint256 price) internal {
        vm.prank(buyer);
        market.buyNFT{value: price}(listingId, price);
    }

    function eq(uint256 a, uint256 b) internal pure {
        require(a == b, "uint mismatch");
    }

    function eq(address a, address b) internal pure {
        require(a == b, "address mismatch");
    }
}
