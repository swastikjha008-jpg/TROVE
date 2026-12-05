// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {TroveNFT} from "./TroveNFT.sol";

/// @title TroveCollectionFactory
/// @notice Permissionless deployment and registry of TroveNFT collections.
/// @dev There is no way to register an externally deployed contract.
contract TroveCollectionFactory {
    uint96 public constant MAX_ROYALTY_BPS = 1_000;
    uint256 public constant MAX_NAME_LENGTH = 64;
    uint256 public constant MAX_SYMBOL_LENGTH = 16;
    uint256 public constant MAX_URI_LENGTH = 512;

    mapping(address collection => bool) private _registered;

    event CollectionCreated(
        address indexed collection,
        address indexed creator,
        string name,
        string symbol,
        string collectionURI,
        uint96 royaltyBps
    );

    error InvalidName();
    error InvalidSymbol();
    error InvalidURI();
    error RoyaltyTooHigh(uint96 bps);

    function createCollection(
        string calldata name,
        string calldata symbol,
        string calldata collectionURI,
        uint96 royaltyBps
    ) external returns (address collection) {
        if (bytes(name).length == 0 || bytes(name).length > MAX_NAME_LENGTH) {
            revert InvalidName();
        }
        if (bytes(symbol).length == 0 || bytes(symbol).length > MAX_SYMBOL_LENGTH) revert InvalidSymbol();
        if (bytes(collectionURI).length == 0 || bytes(collectionURI).length > MAX_URI_LENGTH) revert InvalidURI();
        if (royaltyBps > MAX_ROYALTY_BPS) revert RoyaltyTooHigh(royaltyBps);

        // TroveNFT's constructor makes no external calls, so there is no reentrancy window.
        collection = address(new TroveNFT(name, symbol, collectionURI, msg.sender, royaltyBps));
        _registered[collection] = true;
        emit CollectionCreated(collection, msg.sender, name, symbol, collectionURI, royaltyBps);
    }

    function isRegisteredCollection(address collection) external view returns (bool) {
        return _registered[collection];
    }
}
