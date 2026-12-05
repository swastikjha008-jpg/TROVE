// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {TroveNFT} from "../src/TroveNFT.sol";
import {TroveCollectionFactory} from "../src/TroveCollectionFactory.sol";
import {TroveMarketplace} from "../src/TroveMarketplace.sol";

interface Vm {
    function startBroadcast() external;
    function stopBroadcast() external;
    function envAddress(string calldata) external view returns (address);
    function envString(string calldata) external view returns (string memory);
}

/// @notice Anvil-only demo data. SEED_TOKEN_URI is a local mock, not a pinned asset.
contract SeedLocal {
    Vm private constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    function run() external {
        require(block.chainid == 31337, "local only");
        TroveCollectionFactory factory = TroveCollectionFactory(vm.envAddress("COLLECTION_FACTORY_ADDRESS"));
        TroveMarketplace market = TroveMarketplace(vm.envAddress("MARKETPLACE_CONTRACT_ADDRESS"));
        address creator = vm.envAddress("SEED_CREATOR");
        string memory tokenURI = vm.envString("SEED_TOKEN_URI");
        vm.startBroadcast();
        TroveNFT nft = TroveNFT(factory.createCollection("Local Demo", "DEMO", "ipfs://localmock-demo-collection", 500));
        nft.setApprovalForAll(address(market), true);
        for (uint256 i = 1; i <= 3; ++i) {
            uint256 id = nft.mint(creator, tokenURI);
            market.listNFT(address(nft), id, i * 0.1 ether);
        }
        vm.stopBroadcast();
    }
}
