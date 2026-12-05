// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {TroveNFT} from "./TroveNFT.sol";
import {TroveCollectionFactory} from "./TroveCollectionFactory.sol";

/// @title TroveMarketplace
/// @notice Non-custodial fixed-price marketplace with pull payments.
contract TroveMarketplace is ReentrancyGuard, Pausable, Ownable2Step {
    uint16 public constant MAX_FEE_BPS = 500;
    uint16 public constant DEFAULT_FEE_BPS = 250;
    uint256 private constant BPS = 10_000;

    struct Listing {
        uint256 listingId;
        address collection;
        uint256 tokenId;
        address seller;
        uint256 price;
        bool active;
        uint256 ownershipVersion;
        uint16 feeBps;
        address feeRecipient;
        uint256 createdAt;
    }

    TroveCollectionFactory public immutable factory;
    uint16 public marketplaceFeeBps = DEFAULT_FEE_BPS;
    address public feeRecipient;
    uint256 public listingCount;
    /// @notice Sum of all unwithdrawn credits.
    uint256 public totalProceeds;

    mapping(uint256 listingId => Listing) private _listings;
    mapping(address collection => mapping(uint256 tokenId => uint256)) public activeListingId;
    mapping(address account => uint256) public proceeds;

    event NFTListed(
        uint256 indexed listingId,
        address indexed collection,
        uint256 indexed tokenId,
        address seller,
        uint256 price,
        uint256 ownershipVersion,
        uint16 feeBps,
        address feeRecipient
    );
    event ListingPriceUpdated(uint256 indexed listingId, uint256 oldPrice, uint256 newPrice);
    event ListingCancelled(uint256 indexed listingId);
    event ListingInvalidated(uint256 indexed listingId);
    event NFTSold(
        uint256 indexed listingId,
        address indexed buyer,
        address indexed seller,
        address collection,
        uint256 tokenId,
        uint256 price,
        uint256 marketplaceFee,
        uint256 royalty,
        address royaltyRecipient
    );
    event ProceedsWithdrawn(address indexed account, uint256 amount);
    event MarketplaceFeeUpdated(uint16 oldFeeBps, uint16 newFeeBps);
    event FeeRecipientUpdated(address indexed oldRecipient, address indexed newRecipient);

    error ZeroAddress();
    error ZeroPrice();
    error UnregisteredCollection();
    error NotTokenOwner();
    error NotApproved();
    error AlreadyListed(uint256 listingId);
    error ListingNotActive();
    error NotSeller();
    error StaleListing();
    error ListingNotStale();
    error PriceMismatch(uint256 expected, uint256 actual);
    error WrongPayment(uint256 required, uint256 sent);
    error SelfPurchase();
    error DeductionsExceedPrice();
    error NoProceeds();
    error WithdrawFailed();
    error FeeTooHigh(uint16 feeBps);
    error RenounceDisabled();

    constructor(TroveCollectionFactory factory_, address feeRecipient_, address owner_) Ownable(owner_) {
        if (address(factory_) == address(0) || feeRecipient_ == address(0)) revert ZeroAddress();
        factory = factory_;
        feeRecipient = feeRecipient_;
    }

    function listNFT(address collection, uint256 tokenId, uint256 price)
        external
        nonReentrant
        whenNotPaused
        returns (uint256 listingId)
    {
        if (price == 0) revert ZeroPrice();
        if (!factory.isRegisteredCollection(collection)) revert UnregisteredCollection();
        TroveNFT nft = TroveNFT(collection);
        if (nft.ownerOf(tokenId) != msg.sender) revert NotTokenOwner();
        if (!_isApproved(nft, msg.sender, tokenId)) revert NotApproved();

        uint256 previous = activeListingId[collection][tokenId];
        if (previous != 0) {
            if (!_isStale(_listings[previous])) revert AlreadyListed(previous);
            _deactivate(_listings[previous]);
            emit ListingInvalidated(previous);
        }

        listingId = ++listingCount;
        uint256 version = nft.ownershipVersion(tokenId);
        _listings[listingId] = Listing({
            listingId: listingId,
            collection: collection,
            tokenId: tokenId,
            seller: msg.sender,
            price: price,
            active: true,
            ownershipVersion: version,
            feeBps: marketplaceFeeBps,
            feeRecipient: feeRecipient,
            createdAt: block.timestamp
        });
        activeListingId[collection][tokenId] = listingId;
        emit NFTListed(listingId, collection, tokenId, msg.sender, price, version, marketplaceFeeBps, feeRecipient);
    }

    function updateListingPrice(uint256 listingId, uint256 newPrice) external whenNotPaused {
        Listing storage l = _activeListing(listingId);
        if (l.seller != msg.sender) revert NotSeller();
        if (newPrice == 0) revert ZeroPrice();
        if (_isStale(l)) revert StaleListing();
        emit ListingPriceUpdated(listingId, l.price, newPrice);
        l.price = newPrice;
    }

    /// @notice Available while paused.
    function cancelListing(uint256 listingId) external {
        Listing storage l = _activeListing(listingId);
        if (l.seller != msg.sender) revert NotSeller();
        _deactivate(l);
        emit ListingCancelled(listingId);
    }

    /// @notice Anyone may remove a listing that can no longer execute.
    function invalidateStaleListing(uint256 listingId) external {
        Listing storage l = _activeListing(listingId);
        if (!_isStale(l)) revert ListingNotStale();
        _deactivate(l);
        emit ListingInvalidated(listingId);
    }

    function buyNFT(uint256 listingId, uint256 expectedPrice) external payable nonReentrant whenNotPaused {
        Listing storage l = _activeListing(listingId);
        if (!factory.isRegisteredCollection(l.collection)) revert UnregisteredCollection();
        uint256 price = l.price;
        if (price != expectedPrice) revert PriceMismatch(expectedPrice, price);
        address seller = l.seller;
        if (msg.sender == seller) revert SelfPurchase();
        TroveNFT nft = TroveNFT(l.collection);
        uint256 tokenId = l.tokenId;
        if (nft.ownerOf(tokenId) != seller || nft.ownershipVersion(tokenId) != l.ownershipVersion) {
            revert StaleListing();
        }
        if (!_isApproved(nft, seller, tokenId)) revert NotApproved();
        if (msg.value != price) revert WrongPayment(price, msg.value);

        uint256 fee = price * l.feeBps / BPS;
        (address royaltyRecipient, uint256 royalty) = nft.royaltyInfo(tokenId, price);
        if (royaltyRecipient == address(0)) royalty = 0;
        if (fee + royalty > price) revert DeductionsExceedPrice();

        _deactivate(l);
        _credit(seller, price - fee - royalty);
        _credit(l.feeRecipient, fee);
        _credit(royaltyRecipient, royalty);
        totalProceeds += price;

        // Emitted before the transfer so log order stays correct if the receiver acts in its callback.
        emit NFTSold(listingId, msg.sender, seller, address(nft), tokenId, price, fee, royalty, royaltyRecipient);
        nft.safeTransferFrom(seller, msg.sender, tokenId);
    }

    /// @notice Available while paused.
    function withdrawProceeds() external nonReentrant {
        uint256 amount = proceeds[msg.sender];
        if (amount == 0) revert NoProceeds();
        proceeds[msg.sender] = 0;
        totalProceeds -= amount;
        emit ProceedsWithdrawn(msg.sender, amount);
        (bool ok,) = msg.sender.call{value: amount}("");
        if (!ok) revert WithdrawFailed();
    }

    function getListing(uint256 listingId) external view returns (Listing memory) {
        return _listings[listingId];
    }

    function setMarketplaceFee(uint16 feeBps) external onlyOwner {
        if (feeBps > MAX_FEE_BPS) revert FeeTooHigh(feeBps);
        emit MarketplaceFeeUpdated(marketplaceFeeBps, feeBps);
        marketplaceFeeBps = feeBps;
    }

    function setFeeRecipient(address recipient) external onlyOwner {
        if (recipient == address(0)) revert ZeroAddress();
        emit FeeRecipientUpdated(feeRecipient, recipient);
        feeRecipient = recipient;
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    /// @dev Disabled so a paused market can never become permanently stuck.
    function renounceOwnership() public view override onlyOwner {
        revert RenounceDisabled();
    }

    function _activeListing(uint256 listingId) private view returns (Listing storage l) {
        l = _listings[listingId];
        if (!l.active) revert ListingNotActive();
    }

    function _deactivate(Listing storage l) private {
        l.active = false;
        delete activeListingId[l.collection][l.tokenId];
    }

    function _credit(address account, uint256 amount) private {
        if (amount != 0) proceeds[account] += amount;
    }

    function _isApproved(TroveNFT nft, address owner_, uint256 tokenId) private view returns (bool) {
        return nft.getApproved(tokenId) == address(this) || nft.isApprovedForAll(owner_, address(this));
    }

    /// @dev Tokens cannot be burned, so ownerOf does not revert for listed tokens.
    function _isStale(Listing storage l) private view returns (bool) {
        TroveNFT nft = TroveNFT(l.collection);
        return nft.ownerOf(l.tokenId) != l.seller || nft.ownershipVersion(l.tokenId) != l.ownershipVersion
            || !_isApproved(nft, l.seller, l.tokenId);
    }
}
