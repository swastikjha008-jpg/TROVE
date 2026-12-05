// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {TroveCollectionFactory} from "../src/TroveCollectionFactory.sol";
import {TroveMarketplace} from "../src/TroveMarketplace.sol";

interface Vm {
    function startBroadcast() external;
    function stopBroadcast() external;
    function envAddress(string calldata) external view returns (address);
}

/// @notice Deploys the factory and marketplace. The signer is supplied on the command line.
contract Deploy {
    Vm private constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    function run() external returns (TroveCollectionFactory factory, TroveMarketplace market) {
        require(block.chainid == 31337 || block.chainid == 11155111, "unsupported chain");
        address recipient = vm.envAddress("MARKETPLACE_FEE_RECIPIENT");
        address admin = vm.envAddress("MARKETPLACE_ADMIN");
        vm.startBroadcast();
        factory = new TroveCollectionFactory();
        market = new TroveMarketplace(factory, recipient, admin);
        vm.stopBroadcast();
        require(market.feeRecipient() == recipient && market.owner() == admin, "bad config");
        require(market.marketplaceFeeBps() == 250, "bad fee");
    }
}
