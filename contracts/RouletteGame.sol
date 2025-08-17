// SPDX-License-Identifier: MIT
pragma solidity ^0.8.18;

import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@openzeppelin/contracts/security/Pausable.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title RouletteGame
 * @dev A roulette game implementation using Chainlink VRF
 */
contract RouletteGame is ReentrancyGuard, Pausable, Ownable {
    // VRF Configuration
    address private immutable i_vrfCoordinator;
    bytes32 private immutable i_gasLane;
    uint64 private immutable i_subscriptionId;
    uint32 private immutable i_callbackGasLimit;
    uint16 private immutable i_requestConfirmations;
    uint32 private immutable i_numWords;

    // Game Configuration
    uint256 public constant NUM_TABLES = 10;
    uint256 public constant BET_MULTIPLIER = 11; // 11:1 payout
    uint256 public constant MIN_BET = 0.001 ether;
    uint256 public constant MAX_BET = 1 ether;
    
    // Game State
    uint256 public currentRound = 0;
    bool public roundOpen = false;
    bool public roundClosed = false;
    uint256 public roundCloseTime;
    uint256 public constant ROUND_DURATION = 5 minutes;
    
    // VRF Request State
    uint256 public vrfRequestId;
    bool public vrfRequested = false;
    bool public vrfCompleted = false;
    
    // Table Results (set after VRF callback)
    mapping(uint256 => uint256) public tableResults; // tableId => result (0-36)
    
    // Player Bets
    struct Bet {
        uint256 tableId;
        uint256 rowNumber; // 0-11 (each row has 3 numbers)
        uint256 amount;
        bool claimed;
    }
    
    mapping(address => mapping(uint256 => Bet)) public playerBets; // player => round => bet
    mapping(uint256 => mapping(uint256 => uint256)) public tableBets; // round => tableId => total bet amount
    mapping(uint256 => mapping(uint256 => mapping(uint256 => uint256))) public tableRowBets; // round => tableId => row => total bet amount
    
    // Events
    event RoundOpened(uint256 indexed round);
    event RoundClosed(uint256 indexed round);
    event BetPlaced(address indexed player, uint256 indexed round, uint256 tableId, uint256 row, uint256 amount);
    event VRFRequested(uint256 indexed round, uint256 requestId);
    event VRFCompleted(uint256 indexed round, uint256 requestId);
    event BetClaimed(address indexed player, uint256 indexed round, uint256 amount);
    event BankrollFunded(uint256 amount);
    
    // Errors
    error InvalidTableId();
    error InvalidRowNumber();
    error InvalidBetAmount();
    error RoundNotOpen();
    error RoundNotClosed();
    error VRFNotCompleted();
    error BetAlreadyClaimed();
    error NoBetFound();
    error InsufficientBalance();
    
    constructor(
        address vrfCoordinatorV2,
        bytes32 gasLane,
        uint64 subscriptionId,
        uint32 callbackGasLimit,
        uint16 requestConfirmations,
        uint32 numWords
    ) {
        i_vrfCoordinator = vrfCoordinatorV2;
        i_gasLane = gasLane;
        i_subscriptionId = subscriptionId;
        i_callbackGasLimit = callbackGasLimit;
        i_requestConfirmations = requestConfirmations;
        i_numWords = numWords;
    }
    
    /**
     * @dev Opens a new round for betting
     */
    function openRound() external onlyOwner {
        require(!roundOpen, "Round already open");
        require(!roundClosed, "Previous round not completed");
        
        currentRound++;
        roundOpen = true;
        roundClosed = false;
        vrfRequested = false;
        vrfCompleted = false;
        roundCloseTime = block.timestamp + ROUND_DURATION;
        
        emit RoundOpened(currentRound);
    }
    
    /**
     * @dev Closes the current round and requests VRF
     */
    function closeRound() external onlyOwner {
        require(roundOpen, "Round not open");
        require(block.timestamp >= roundCloseTime, "Round duration not met");
        
        roundOpen = false;
        roundClosed = true;
        
        // Request VRF for all tables
        requestVRF();
        
        emit RoundClosed(currentRound);
    }
    
    /**
     * @dev Places a bet on a specific table and row
     */
    function placeBet(uint256 tableId, uint256 rowNumber) external payable nonReentrant {
        if (tableId >= NUM_TABLES) revert InvalidTableId();
        if (rowNumber >= 12) revert InvalidRowNumber(); // 12 rows (0-11)
        if (msg.value < MIN_BET || msg.value > MAX_BET) revert InvalidBetAmount();
        if (!roundOpen) revert RoundNotOpen();
        
        // Check if player already has a bet in this round
        require(playerBets[msg.sender][currentRound].amount == 0, "Already bet in this round");
        
        // Create bet
        playerBets[msg.sender][currentRound] = Bet({
            tableId: tableId,
            rowNumber: rowNumber,
            amount: msg.value,
            claimed: false
        });
        
        // Update table totals
        tableBets[currentRound][tableId] += msg.value;
        tableRowBets[currentRound][tableId][rowNumber] += msg.value;
        
        emit BetPlaced(msg.sender, currentRound, tableId, rowNumber, msg.value);
    }
    
    /**
     * @dev Claims winnings for a completed round
     */
    function claimWinnings(uint256 round) external nonReentrant {
        if (round > currentRound) revert InvalidTableId();
        if (round == currentRound && !roundClosed) revert RoundNotClosed();
        if (!vrfCompleted) revert VRFNotCompleted();
        
        Bet storage bet = playerBets[msg.sender][round];
        if (bet.amount == 0) revert NoBetFound();
        if (bet.claimed) revert BetAlreadyClaimed();
        
        bet.claimed = true;
        
        uint256 winnings = calculateWinnings(msg.sender, round);
        
        if (winnings > 0) {
            // Check if contract has enough balance to pay winnings
            require(address(this).balance >= winnings, "Insufficient contract balance");
            
            (bool success, ) = payable(msg.sender).call{value: winnings}("");
            require(success, "Transfer failed");
            emit BetClaimed(msg.sender, round, winnings);
        }
    }
    
    /**
     * @dev Calculates winnings for a player in a specific round
     */
    function calculateWinnings(address player, uint256 round) public view returns (uint256) {
        Bet storage bet = playerBets[player][round];
        if (bet.amount == 0) return 0;
        
        if (!vrfCompleted) return 0; // VRF not completed
        
        uint256 tableResult = tableResults[bet.tableId];
        
        // Check if the bet row contains the winning number
        if (isWinningRow(bet.rowNumber, tableResult)) {
            return bet.amount * BET_MULTIPLIER;
        }
        
        return 0;
    }
    
    /**
     * @dev Checks if a row contains the winning number
     */
    function isWinningRow(uint256 rowNumber, uint256 winningNumber) public pure returns (bool) {
        // Handle special case for 0
        if (winningNumber == 0) {
            return false; // 0 is not part of any row bet
        }
        
        // Calculate the range for this row
        uint256 startNumber = rowNumber * 3 + 1; // Start from 1, not 0
        uint256 endNumber = startNumber + 2;
        
        return winningNumber >= startNumber && winningNumber <= endNumber;
    }
    
    /**
     * @dev Requests VRF for all table results
     */
    function requestVRF() private {
        require(!vrfRequested, "VRF already requested");
        
        // Call the mock VRF coordinator
        (bool success, bytes memory data) = i_vrfCoordinator.call(
            abi.encodeWithSignature(
                "requestRandomWords(bytes32,uint64,uint16,uint32,uint32)",
                i_gasLane,
                i_subscriptionId,
                i_requestConfirmations,
                i_callbackGasLimit,
                i_numWords
            )
        );
        
        require(success, "VRF request failed");
        
        // Decode the request ID from the response
        vrfRequestId = abi.decode(data, (uint256));
        vrfRequested = true;
        
        emit VRFRequested(currentRound, vrfRequestId);
    }
    
    /**
     * @dev VRF callback function - processes random words for all tables
     * This function is called by the mock VRF coordinator
     */
    function fulfillRandomWords(uint256 requestId, uint256[] memory randomWords) external {
        require(msg.sender == i_vrfCoordinator, "Only VRF coordinator can call");
        require(requestId == vrfRequestId, "Invalid request ID");
        
        // Process random words for each table
        for (uint256 i = 0; i < NUM_TABLES && i < randomWords.length; i++) {
            // Convert random word to roulette number (0-36)
            tableResults[i] = randomWords[i] % 36 + 1;
        }
        
        vrfCompleted = true;
        emit VRFCompleted(currentRound, requestId);
    }
    
    /**
     * @dev Emergency function to pause the contract
     */
    function pause() external onlyOwner {
        _pause();
    }
    
    /**
     * @dev Emergency function to unpause the contract
     */
    function unpause() external onlyOwner {
        _unpause();
    }
    
    /**
     * @dev Funds the contract with bankroll (only owner)
     */
    function fundBankroll() external payable onlyOwner {
        require(msg.value > 0, "Must send ETH to fund bankroll");
        emit BankrollFunded(msg.value);
    }
    
    /**
     * @dev Withdraws accumulated fees (only owner)
     */
    function withdrawFees() external onlyOwner {
        uint256 balance = address(this).balance;
        (bool success, ) = payable(owner()).call{value: balance}("");
        require(success, "Transfer failed");
    }
    
    /**
     * @dev Gets the current game state
     */
    function getGameState() external view returns (
        uint256 _currentRound,
        bool _roundOpen,
        bool _roundClosed,
        uint256 _roundCloseTime,
        bool _vrfRequested,
        uint256 _vrfRequestId
    ) {
        return (
            currentRound,
            roundOpen,
            roundClosed,
            roundCloseTime,
            vrfRequested,
            vrfRequestId
        );
    }
    
    /**
     * @dev Gets table results for the current round
     */
    function getTableResults() external view returns (uint256[] memory) {
        uint256[] memory results = new uint256[](NUM_TABLES);
        for (uint256 i = 0; i < NUM_TABLES; i++) {
            results[i] = tableResults[i];
        }
        return results;
    }
    
    /**
     * @dev Gets bet information for a player in a specific round
     */
    function getPlayerBet(address player, uint256 round) external view returns (
        uint256 tableId,
        uint256 rowNumber,
        uint256 amount,
        bool claimed
    ) {
        Bet storage bet = playerBets[player][round];
        return (bet.tableId, bet.rowNumber, bet.amount, bet.claimed);
    }
    
    /**
     * @dev Gets total bets for a table in a specific round
     */
    function getTableBets(uint256 round, uint256 tableId) external view returns (uint256) {
        return tableBets[round][tableId];
    }
    
    /**
     * @dev Gets total bets for a specific row on a table in a specific round
     */
    function getTableRowBets(uint256 round, uint256 tableId, uint256 row) external view returns (uint256) {
        return tableRowBets[round][tableId][row];
    }
    
    // Receive function to accept ETH
    receive() external payable {}
}
