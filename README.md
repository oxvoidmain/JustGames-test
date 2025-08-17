# Roulette Game Smart Contract

A decentralized roulette game implementation using Chainlink VRF (Verifiable Random Function) for provably fair randomness.

## Overview

This smart contract implements a casino-style roulette game with the following features:

- **10 Tables**: All tables operate simultaneously
- **3-Number Bet**: Players bet on rows of 3 consecutive numbers (pays 11:1)
- **Two-Phase Protocol**: Commit phase for betting, reveal phase for results
- **Single VRF Request**: One Chainlink VRF call determines all table results
- **Provably Fair**: All randomness is verifiable on-chain

## Game Mechanics

### Betting Structure
- Each row contains 3 consecutive numbers (e.g., Row 0: 1,2,3; Row 1: 4,5,6)
- Players bet on a specific table and row
- Minimum bet: 0.001 ETH, Maximum bet: 1 ETH
- Payout: 11x the bet amount for winning bets

### Game Flow
1. **Round Opens**: Casino opens betting for a new round
2. **Betting Phase**: Players place bets on tables and rows (5-minute window)
3. **Round Closes**: Betting closes and VRF is requested
4. **Results Revealed**: Chainlink VRF provides random numbers for all tables
5. **Winnings Claimed**: Players claim their winnings based on results

### Table Results
- Each table gets a unique random number (0-36)
- Number 0 is special and doesn't win any row bet
- Results are determined by a single VRF request for efficiency

## Smart Contract Architecture

### Core Contracts
- `RouletteGame.sol`: Main game contract
- `MockVRFCoordinatorV2.sol`: Mock VRF coordinator for testing

### Key Features
- **VRFConsumerBaseV2**: Integrates with Chainlink VRF
- **ReentrancyGuard**: Prevents reentrancy attacks
- **Pausable**: Emergency pause functionality
- **Ownable**: Access control for casino operations

### State Management
- Round tracking and timing
- Player bet storage and validation
- Table result mapping
- VRF request state management

## Installation and Setup

### Prerequisites
- Node.js (v14 or higher)
- npm or yarn
- Hardhat development environment

### Dependencies
```bash
npm install
```

### Compilation
```bash
npm run compile
```

### Testing
```bash
npm test
```

### Deployment
```bash
npx hardhat run scripts/deployRoulette.js --network <network>
```

## Testing

The test suite covers:
- Contract deployment and initialization
- Round management (open/close)
- Bet placement and validation
- VRF integration and result processing
- Winning calculation and payout logic
- Security features and edge cases

### Running Tests
```bash
# Run all tests
npm test

# Run specific test file
npx hardhat test test/rouletteGame.test.js

# Run with coverage
npx hardhat coverage
```

## Configuration

### VRF Parameters
- `vrfCoordinatorV2`: Chainlink VRF coordinator address
- `gasLane`: Gas lane key hash for VRF requests
- `subscriptionId`: VRF subscription ID
- `callbackGasLimit`: Gas limit for VRF callback
- `requestConfirmations`: Number of block confirmations
- `numWords`: Number of random words (10 for 10 tables)

### Game Parameters
- `NUM_TABLES`: Number of roulette tables (10)
- `BET_MULTIPLIER`: Payout multiplier (11)
- `MIN_BET`: Minimum bet amount (0.001 ETH)
- `MAX_BET`: Maximum bet amount (1 ETH)
- `ROUND_DURATION`: Betting window duration (5 minutes)

## Security Features

- **Reentrancy Protection**: Prevents reentrancy attacks
- **Access Control**: Only owner can manage rounds and withdraw fees
- **Input Validation**: Comprehensive parameter validation
- **Emergency Pause**: Ability to pause the contract if needed
- **VRF Verification**: Ensures random numbers are authentic

## Gas Optimization

- Efficient storage patterns for bet tracking
- Single VRF request for all table results
- Minimal state changes during gameplay
- Optimized data structures for lookups

## Limitations and Considerations

### Current Implementation
- Single bet per player per round
- Fixed betting window duration
- Manual round management by owner
- Basic fee collection mechanism

### Production Considerations
- **Oracle Security**: Ensure VRF coordinator is secure and reliable
- **Gas Costs**: Monitor gas costs for VRF requests and callbacks
- **Scalability**: Consider batching mechanisms for high-volume scenarios
- **Liquidity Management**: Implement proper bankroll management
- **Audit**: Comprehensive security audit before mainnet deployment

## Future Enhancements

- **Multiple Bet Types**: Support for different bet types (single numbers, colors, etc.)
- **Dynamic Betting**: Variable betting windows and limits
- **Player Management**: Player registration and loyalty programs
- **Advanced Analytics**: Game statistics and player tracking
- **Multi-Chain Support**: Cross-chain compatibility

## License

MIT License - see LICENSE file for details.

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests for new functionality
5. Submit a pull request

## Support

For questions or issues, please open an issue on the repository or contact the development team.
