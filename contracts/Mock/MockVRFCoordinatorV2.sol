// SPDX-License-Identifier: MIT
pragma solidity ^0.8.18;

/**
 * @title MockVRFCoordinatorV2
 * @dev Mock implementation of Chainlink VRF Coordinator for testing
 */
contract MockVRFCoordinatorV2 {
    // Events
    event RandomWordsRequested(
        bytes32 indexed keyHash,
        uint256 requestId,
        uint256 preSeed,
        uint64 indexed subId,
        uint16 minimumRequestConfirmations,
        uint32 callbackGasLimit,
        uint32 numWords,
        address indexed sender
    );

    event RandomWordsFulfilled(
        uint256 indexed requestId,
        uint256 outputSeed,
        uint96 payment,
        bool success
    );

    // State
    mapping(uint256 => address) public requestIdToSender;
    mapping(uint256 => uint32) public requestIdToNumWords;
    uint256 public nextRequestId = 1;

    // Mock random words for testing
    uint256[] public mockRandomWords;

    /**
     * @dev Sets mock random words for testing
     */
    function setMockRandomWords(uint256[] memory _randomWords) external {
        mockRandomWords = _randomWords;
    }

    /**
     * @dev Requests random words (mock implementation)
     */
    function requestRandomWords(
        bytes32 keyHash,
        uint64 subId,
        uint16 requestConfirmations,
        uint32 callbackGasLimit,
        uint32 numWords
    ) external returns (uint256 requestId) {
        requestId = nextRequestId++;
        requestIdToSender[requestId] = msg.sender;
        requestIdToNumWords[requestId] = numWords;

        emit RandomWordsRequested(
            keyHash,
            requestId,
            0, // preSeed
            subId,
            requestConfirmations,
            callbackGasLimit,
            numWords,
            msg.sender
        );

        return requestId;
    }

    /**
     * @dev Fulfills a random words request (mock implementation)
     */
    function fulfillRandomWords(uint256 requestId) external {
        address sender = requestIdToSender[requestId];
        uint32 numWords = requestIdToNumWords[requestId];
        
        require(sender != address(0), "Invalid request ID");
        
        // Generate mock random words or use preset ones
        uint256[] memory randomWords = new uint256[](numWords);
        
        if (mockRandomWords.length >= numWords) {
            for (uint256 i = 0; i < numWords; i++) {
                randomWords[i] = mockRandomWords[i];
            }
        } else {
            // Generate deterministic "random" words for testing
            for (uint256 i = 0; i < numWords; i++) {
                randomWords[i] = uint256(keccak256(abi.encodePacked(requestId, i, block.timestamp)));
            }
        }

        // Call the consumer contract
        (bool success, ) = sender.call(
            abi.encodeWithSignature(
                "fulfillRandomWords(uint256,uint256[])",
                requestId,
                randomWords
            )
        );

        require(success, "VRF callback failed");

        emit RandomWordsFulfilled(requestId, 0, 0, true);
    }
}
