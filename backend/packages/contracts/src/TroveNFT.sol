// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC721URIStorage} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import {ERC2981} from "@openzeppelin/contracts/token/common/ERC2981.sol";
import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";

/// @title TroveNFT
/// @notice Creator-owned ERC-721 collection. Metadata and royalty are immutable.
contract TroveNFT is ERC721URIStorage, ERC2981, Ownable2Step {
    uint96 public constant MAX_ROYALTY_BPS = 1_000;

    /// @notice Collection-level metadata URI.
    string public contractURI;
    /// @notice Number of tokens minted; token IDs start at 1.
    uint256 public totalMinted;

    mapping(uint256 tokenId => uint256) private _ownershipVersion;

    error ZeroRecipient();
    error EmptyURI();
    error RoyaltyTooHigh(uint96 bps);

    constructor(
        string memory name_,
        string memory symbol_,
        string memory collectionURI_,
        address creator_,
        uint96 royaltyBps_
    ) ERC721(name_, symbol_) Ownable(creator_) {
        if (royaltyBps_ > MAX_ROYALTY_BPS) revert RoyaltyTooHigh(royaltyBps_);
        if (bytes(collectionURI_).length == 0) revert EmptyURI();
        contractURI = collectionURI_;
        // The royalty receiver stays the original creator even if collection ownership moves.
        if (royaltyBps_ != 0) _setDefaultRoyalty(creator_, royaltyBps_);
    }

    /// @notice Mint a token with immutable metadata. Collection owner only.
    function mint(address recipient, string calldata uri) external onlyOwner returns (uint256 tokenId) {
        if (recipient == address(0)) revert ZeroRecipient();
        if (bytes(uri).length == 0) revert EmptyURI();
        tokenId = ++totalMinted;
        // All state is written before the receiver callback in _safeMint.
        _setTokenURI(tokenId, uri);
        _safeMint(recipient, tokenId);
    }

    /// @notice Increases on every mint and transfer. Used to invalidate old listings.
    function ownershipVersion(uint256 tokenId) external view returns (uint256) {
        _requireOwned(tokenId);
        return _ownershipVersion[tokenId];
    }

    function _update(address to, uint256 tokenId, address auth) internal override returns (address from) {
        from = super._update(to, tokenId, auth);
        ++_ownershipVersion[tokenId];
    }

    function supportsInterface(bytes4 interfaceId) public view override(ERC721URIStorage, ERC2981) returns (bool) {
        return super.supportsInterface(interfaceId);
    }
}
