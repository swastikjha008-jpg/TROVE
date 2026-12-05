// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Base} from "./Base.t.sol";
import {TroveNFT} from "../src/TroveNFT.sol";
import {TroveMarketplace} from "../src/TroveMarketplace.sol";

contract TroveMarketplaceFuzzTest is Base {
    function testFuzz_split(uint96 rawPrice, uint16 rawFee, uint16 rawRoyalty) public {
        uint256 price = uint256(rawPrice) + 1;
        uint16 fee = rawFee % 501;
        uint96 royaltyBps = uint96(rawRoyalty % 1001);
        vm.prank(admin);
        market.setMarketplaceFee(fee);
        vm.prank(creator);
        nft = TroveNFT(factory.createCollection("F", "F", "ipfs://f", royaltyBps));
        (, uint256 id) = _list(price);
        vm.deal(buyer, price);
        _buy(id, price);
        eq(market.proceeds(treasury), price * fee / 10_000);
        eq(market.proceeds(creator), price * royaltyBps / 10_000);
        eq(market.proceeds(seller) + market.proceeds(treasury) + market.proceeds(creator), price);
    }

    function testFuzz_unknownListing(uint256 id) public {
        vm.prank(buyer);
        vm.expectRevert(TroveMarketplace.ListingNotActive.selector);
        market.buyNFT(id, 0);
    }

    function testFuzz_unknownToken(uint256 tokenId) public {
        vm.expectRevert();
        market.listNFT(address(nft), tokenId, 1);
    }

    function testFuzz_lifecycle(uint8[8] calldata actions) public {
        uint256 tokenId = _mintApproved(seller);
        uint256 id;
        for (uint256 i; i < actions.length; ++i) {
            bool active = id != 0 && market.getListing(id).active;
            vm.startPrank(seller);
            if (!active) id = market.listNFT(address(nft), tokenId, 1 ether);
            else if (actions[i] % 2 == 0) market.cancelListing(id);
            else market.updateListingPrice(id, uint256(actions[i]) + 1);
            vm.stopPrank();
            eq(nft.ownerOf(tokenId), seller);
        }
    }
}
