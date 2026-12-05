// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Base} from "./Base.t.sol";
import {TroveNFT} from "../src/TroveNFT.sol";
import {TroveCollectionFactory} from "../src/TroveCollectionFactory.sol";

contract TroveCollectionFactoryTest is Base {
    function test_createsCreatorOwnedRegisteredCollection() public view {
        eq(nft.owner(), creator);
        require(factory.isRegisteredCollection(address(nft)), "registered");
    }

    function test_arbitraryContractNotRegistered() public {
        TroveNFT rogue = new TroveNFT("R", "R", "ipfs://r", stranger, 0);
        require(!factory.isRegisteredCollection(address(rogue)), "rogue");
    }

    function test_zeroRoyalty() public {
        TroveNFT c = TroveNFT(factory.createCollection("a", "a", "ipfs://a", 0));
        (address to, uint256 amount) = c.royaltyInfo(1, 1 ether);
        eq(to, address(0));
        eq(amount, 0);
    }

    function test_validation() public {
        vm.expectRevert(TroveCollectionFactory.InvalidName.selector);
        factory.createCollection("", "a", "ipfs://a", 0);
        vm.expectRevert(TroveCollectionFactory.InvalidSymbol.selector);
        factory.createCollection("a", "", "ipfs://a", 0);
        vm.expectRevert(TroveCollectionFactory.InvalidURI.selector);
        factory.createCollection("a", "a", "", 0);
        vm.expectRevert(abi.encodeWithSelector(TroveCollectionFactory.RoyaltyTooHigh.selector, uint96(1001)));
        factory.createCollection("a", "a", "ipfs://a", 1001);
    }
}
