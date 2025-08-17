const { ethers } = require("hardhat");

async function main() {
    console.log("🎰 Roulette Game Demo 🎰\n");
    
    // Get signers
    const [owner, player1, player2, player3] = await ethers.getSigners();
    
    console.log("Players:");
    console.log(`Owner: ${owner.address}`);
    console.log(`Player 1: ${player1.address}`);
    console.log(`Player 2: ${player2.address}`);
    console.log(`Player 3: ${player3.address}\n`);
    
    // Deploy mock VRF coordinator
    console.log("Deploying Mock VRF Coordinator...");
    const MockVRFCoordinatorV2 = await ethers.getContractFactory("MockVRFCoordinatorV2");
    const mockVRFCoordinator = await MockVRFCoordinatorV2.deploy();
    console.log(`Mock VRF Coordinator deployed to: ${mockVRFCoordinator.address}\n`);
    
    // Deploy roulette game
    console.log("Deploying Roulette Game...");
    const RouletteGame = await ethers.getContractFactory("RouletteGame");
    const rouletteGame = await RouletteGame.deploy(
        mockVRFCoordinator.address,
        "0x474e34a077df58807dbe9c96d3c009b23b3c6d0cce433e59bbf5b34f823bc56c",
        1, // subscriptionId
        500000, // callbackGasLimit
        3, // requestConfirmations
        10 // numWords
    );
    console.log(`Roulette Game deployed to: ${rouletteGame.address}\n`);
    
    // Game flow demonstration
    console.log("=== GAME FLOW DEMONSTRATION ===\n");
    
    // Step 1: Open round
    console.log("1. Opening betting round...");
    await rouletteGame.openRound();
    console.log(`   Round ${await rouletteGame.currentRound()} opened`);
    console.log(`   Round open: ${await rouletteGame.roundOpen()}`);
    console.log(`   Round closed: ${await rouletteGame.roundClosed()}\n`);
    
    // Step 2: Players place bets
    console.log("2. Players placing bets...");
    const betAmount = ethers.utils.parseEther("0.1");
    
    // Player 1 bets on table 0, row 0 (numbers 1,2,3)
    await rouletteGame.connect(player1).placeBet(0, 0, { value: betAmount });
    console.log(`   Player 1 bet ${ethers.utils.formatEther(betAmount)} ETH on table 0, row 0`);
    
    // Player 2 bets on table 1, row 5 (numbers 16,17,18)
    await rouletteGame.connect(player2).placeBet(1, 5, { value: betAmount });
    console.log(`   Player 2 bet ${ethers.utils.formatEther(betAmount)} ETH on table 1, row 5`);
    
    // Player 3 bets on table 9, row 11 (numbers 34,35,36)
    await rouletteGame.connect(player3).placeBet(9, 11, { value: betAmount });
    console.log(`   Player 3 bet ${ethers.utils.formatEther(betAmount)} ETH on table 9, row 11\n`);
    
    // Step 3: Fast forward time and close round
    console.log("3. Fast forwarding time and closing round...");
    await ethers.provider.send("evm_increaseTime", [5 * 60]); // 5 minutes
    await ethers.provider.send("evm_mine");
    
    await rouletteGame.closeRound();
    console.log(`   Round closed`);
    console.log(`   VRF requested: ${await rouletteGame.vrfRequested()}`);
    console.log(`   VRF request ID: ${await rouletteGame.vrfRequestId()}\n`);
    
    // Step 4: Set VRF results
    console.log("4. Setting VRF results...");
    // Set results: table 0 wins (1), table 1 loses (4), table 9 wins (33)
    const mockRandomWords = [1, 4, 0, 0, 0, 0, 0, 0, 0, 33];
    await mockVRFCoordinator.setMockRandomWords(mockRandomWords);
    console.log("   Mock random words set");
    
    // Fulfill VRF request
    const requestId = await rouletteGame.vrfRequestId();
    await mockVRFCoordinator.fulfillRandomWords(requestId);
    console.log("   VRF request fulfilled\n");
    
    // Step 5: Show results
    console.log("5. Game results:");
    const results = await rouletteGame.getTableResults();
    for (let i = 0; i < results.length; i++) {
        if (results[i] !== 0) {
            console.log(`   Table ${i}: ${results[i]}`);
        }
    }
    console.log();
    
    // Step 6: Calculate winnings
    console.log("6. Calculating winnings:");
    const winnings1 = await rouletteGame.calculateWinnings(player1.address, 1);
    const winnings2 = await rouletteGame.calculateWinnings(player2.address, 1);
    const winnings3 = await rouletteGame.calculateWinnings(player3.address, 1);
    
    console.log(`   Player 1 (table 0, row 0): ${ethers.utils.formatEther(winnings1)} ETH`);
    console.log(`   Player 2 (table 1, row 5): ${ethers.utils.formatEther(winnings2)} ETH`);
    console.log(`   Player 3 (table 9, row 11): ${ethers.utils.formatEther(winnings3)} ETH\n`);
    
    // Step 7: Claim winnings
    console.log("7. Claiming winnings...");
    if (winnings1.gt(0)) {
        await rouletteGame.connect(player1).claimWinnings(1);
        console.log("   Player 1 claimed winnings");
    }
    
    if (winnings2.gt(0)) {
        await rouletteGame.connect(player2).claimWinnings(1);
        console.log("   Player 2 claimed winnings");
    }
    
    if (winnings3.gt(0)) {
        await rouletteGame.connect(player3).claimWinnings(1);
        console.log("   Player 3 claimed winnings");
    }
    console.log();
    
    // Step 8: Show final state
    console.log("8. Final game state:");
    const gameState = await rouletteGame.getGameState();
    console.log(`   Current round: ${gameState._currentRound}`);
    console.log(`   Round open: ${gameState._roundOpen}`);
    console.log(`   Round closed: ${gameState._roundClosed}`);
    console.log(`   VRF requested: ${gameState._vrfRequested}`);
    
    // Show bet status
    const bet1 = await rouletteGame.getPlayerBet(player1.address, 1);
    const bet2 = await rouletteGame.getPlayerBet(player2.address, 1);
    const bet3 = await rouletteGame.getPlayerBet(player3.address, 1);
    
    console.log(`\n   Player 1 bet claimed: ${bet1.claimed}`);
    console.log(`   Player 2 bet claimed: ${bet2.claimed}`);
    console.log(`   Player 3 bet claimed: ${bet3.claimed}`);
    
    console.log("\n=== DEMO COMPLETED ===");
    console.log("\nKey Points:");
    console.log("- All 10 tables get results from a single VRF request");
    console.log("- Each table gets a unique random number (0-36)");
    console.log("- Row bets cover 3 consecutive numbers (pays 11:1)");
    console.log("- Number 0 doesn't win any row bet");
    console.log("- Players can only bet once per round");
    console.log("- Winnings are claimed after VRF completion");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
