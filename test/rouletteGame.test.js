const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("RouletteGame", function () {
    let rouletteGame;
    let mockVRFCoordinator;
    let owner, player1, player2, player3;
    
    const gasLane = "0x474e34a077df58807dbe9c96d3c009b23b3c6d0cce433e59bbf5b34f823bc56c";
    const subscriptionId = 1;
    const callbackGasLimit = 500000;
    const requestConfirmations = 3;
    const numWords = 10;
    
    beforeEach(async function () {
        [owner, player1, player2, player3] = await ethers.getSigners();
        
        const MockVRFCoordinatorV2 = await ethers.getContractFactory("MockVRFCoordinatorV2");
        mockVRFCoordinator = await MockVRFCoordinatorV2.deploy();
        
        const RouletteGame = await ethers.getContractFactory("RouletteGame");
        rouletteGame = await RouletteGame.deploy(
            mockVRFCoordinator.address,
            gasLane,
            subscriptionId,
            callbackGasLimit,
            requestConfirmations,
            numWords
        );
    });
    
    describe("Deployment", function () {
        it("Should deploy with correct initial state", async function () {
            expect(await rouletteGame.currentRound()).to.equal(0);
            expect(await rouletteGame.roundOpen()).to.equal(false);
            expect(await rouletteGame.roundClosed()).to.equal(false);
            expect(await rouletteGame.NUM_TABLES()).to.equal(10);
            expect(await rouletteGame.BET_MULTIPLIER()).to.equal(11);
            expect(await rouletteGame.owner()).to.equal(owner.address);
        });
    });
    
    describe("Round Management", function () {
        it("Should allow owner to open a round", async function () {
            await expect(rouletteGame.openRound())
                .to.emit(rouletteGame, "RoundOpened")
                .withArgs(1);
            
            expect(await rouletteGame.currentRound()).to.equal(1);
            expect(await rouletteGame.roundOpen()).to.equal(true);
            expect(await rouletteGame.roundClosed()).to.equal(false);
        });
        
        it("Should not allow non-owner to open a round", async function () {
            await expect(rouletteGame.connect(player1).openRound())
                .to.be.revertedWith("Ownable: caller is not the owner");
        });
        
        it("Should not allow opening round when one is already open", async function () {
            await rouletteGame.openRound();
            await expect(rouletteGame.openRound())
                .to.be.revertedWith("Round already open");
        });
        
        it("Should allow owner to close a round after duration", async function () {
            await rouletteGame.openRound();
            
            await ethers.provider.send("evm_increaseTime", [5 * 60]);
            await ethers.provider.send("evm_mine");
            
            await expect(rouletteGame.closeRound())
                .to.emit(rouletteGame, "RoundClosed")
                .withArgs(1);
            
            expect(await rouletteGame.roundOpen()).to.equal(false);
            expect(await rouletteGame.roundClosed()).to.equal(true);
        });
        
        it("Should not allow closing round before duration", async function () {
            await rouletteGame.openRound();
            await expect(rouletteGame.closeRound())
                .to.be.revertedWith("Round duration not met");
        });
    });
    
    describe("Betting", function () {
        beforeEach(async function () {
            await rouletteGame.openRound();
        });
        
        it("Should allow player to place a bet", async function () {
            const betAmount = ethers.utils.parseEther("0.1");
            const tableId = 0;
            const rowNumber = 5;
            
            await expect(rouletteGame.connect(player1).placeBet(tableId, rowNumber, { value: betAmount }))
                .to.emit(rouletteGame, "BetPlaced")
                .withArgs(player1.address, 1, tableId, rowNumber, betAmount);
            
            const bet = await rouletteGame.getPlayerBet(player1.address, 1);
            expect(bet.tableId).to.equal(tableId);
            expect(bet.rowNumber).to.equal(rowNumber);
            expect(bet.amount).to.equal(betAmount);
            expect(bet.claimed).to.equal(false);
        });
        
        it("Should not allow betting on invalid row", async function () {
            const betAmount = ethers.utils.parseEther("0.1");
            await expect(rouletteGame.connect(player1).placeBet(0, 12, { value: betAmount }))
                .to.be.revertedWithCustomError(rouletteGame, "InvalidRowNumber");
        });
        
        it("Should not allow betting below minimum", async function () {
            const betAmount = ethers.utils.parseEther("0.0005");
            await expect(rouletteGame.connect(player1).placeBet(0, 5, { value: betAmount }))
                .to.be.revertedWithCustomError(rouletteGame, "InvalidBetAmount");
        });
        
        it("Should not allow betting above maximum", async function () {
            const betAmount = ethers.utils.parseEther("2");
            await expect(rouletteGame.connect(player1).placeBet(0, 5, { value: betAmount }))
                .to.be.revertedWithCustomError(rouletteGame, "InvalidBetAmount");
        });
        
    });
    
    describe("VRF Integration", function () {
        beforeEach(async function () {
            await rouletteGame.openRound();
            await ethers.provider.send("evm_increaseTime", [5 * 60]);
            await ethers.provider.send("evm_mine");
            await rouletteGame.closeRound();
        });
        
        it("Should request VRF when round is closed", async function () {
            expect(await rouletteGame.vrfRequested()).to.equal(true);
            expect(await rouletteGame.vrfRequestId()).to.be.gt(0);
        });
        
        it("Should process VRF results for all tables", async function () {
            // Use large random numbers that will give us valid roulette numbers 1-36
            const mockRandomWords = [12345, 67890, 23456, 78901, 34567, 89012, 45678, 90123, 56789, 12345];
            await mockVRFCoordinator.setMockRandomWords(mockRandomWords);
            
            const requestId = await rouletteGame.vrfRequestId();
            await mockVRFCoordinator.fulfillRandomWords(requestId);
            
            const results = await rouletteGame.getTableResults();
            expect(results.length).to.equal(10);
            
            for (let i = 0; i < results.length; i++) {
                expect(results[i]).to.be.gte(1);
                expect(results[i]).to.be.lte(36);
            }
        });
    });
    
    describe("Winning Calculation", function () {
        it("Should correctly identify winning rows", async function () {
            // Test winning row calculation
            expect(await rouletteGame.isWinningRow(0, 1)).to.equal(true);
            expect(await rouletteGame.isWinningRow(0, 2)).to.equal(true);
            expect(await rouletteGame.isWinningRow(0, 3)).to.equal(true);
            expect(await rouletteGame.isWinningRow(0, 4)).to.equal(false)
            
            expect(await rouletteGame.isWinningRow(1, 4)).to.equal(true);
            expect(await rouletteGame.isWinningRow(1, 5)).to.equal(true);
            expect(await rouletteGame.isWinningRow(1, 6)).to.equal(true);
            
            // Special case: 0 is not part of any row bet
            expect(await rouletteGame.isWinningRow(0, 0)).to.equal(false);
        });
        
        it("Should calculate winnings correctly for winning bets", async function () {
            // Open round and place bet
            await rouletteGame.openRound();
            const betAmount = ethers.utils.parseEther("0.1");
            await rouletteGame.connect(player1).placeBet(0, 0, { value: betAmount });
            
            // Close round and get VRF
            await ethers.provider.send("evm_increaseTime", [5 * 60]);
            await ethers.provider.send("evm_mine");
            await rouletteGame.closeRound();
            
            const mockRandomWords = [36, 0, 0, 0, 0, 0, 0, 0, 0, 0];
            await mockVRFCoordinator.setMockRandomWords(mockRandomWords);
            
            const requestId = await rouletteGame.vrfRequestId();
            await mockVRFCoordinator.fulfillRandomWords(requestId);
            
            const winnings = await rouletteGame.calculateWinnings(player1.address, 1);
            expect(winnings).to.equal(betAmount.mul(11));
        });
        
        it("Should return 0 winnings for losing bets", async function () {
            // Open round and place bet
            await rouletteGame.openRound();
            const betAmount = ethers.utils.parseEther("0.1");
            await rouletteGame.connect(player1).placeBet(0, 0, { value: betAmount });
            
            // Close round and get VRF
            await ethers.provider.send("evm_increaseTime", [5 * 60]);
            await ethers.provider.send("evm_mine");
            await rouletteGame.closeRound();

            const mockRandomWords = [3, 0, 0, 0, 0, 0, 0, 0, 0, 0];
            await mockVRFCoordinator.setMockRandomWords(mockRandomWords);
            
            const requestId = await rouletteGame.vrfRequestId();
            await mockVRFCoordinator.fulfillRandomWords(requestId);
            
            const winnings = await rouletteGame.calculateWinnings(player1.address, 1);
            expect(winnings).to.equal(0);
        });
    });
    
    describe("Claiming Winnings", function () {
        it("Should allow players to claim winnings", async function () {
            // Fund the contract with sufficient bankroll
            await rouletteGame.fundBankroll({ value: ethers.utils.parseEther("10") });
            
            // Open round and place bet
            await rouletteGame.openRound();
            const betAmount = ethers.utils.parseEther("0.1");
            await rouletteGame.connect(player1).placeBet(0, 0, { value: betAmount });
            
            // Close round and get VRF
            await ethers.provider.send("evm_increaseTime", [5 * 60]);
            await ethers.provider.send("evm_mine");
            await rouletteGame.closeRound();
            
            const mockRandomWords = [36, 0, 0, 0, 0, 0, 0, 0, 0, 0];
            await mockVRFCoordinator.setMockRandomWords(mockRandomWords);
            
            const requestId = await rouletteGame.vrfRequestId();
            await mockVRFCoordinator.fulfillRandomWords(requestId);
            
            await expect(rouletteGame.connect(player1).claimWinnings(1))
                .to.emit(rouletteGame, "BetClaimed")
                .withArgs(player1.address, 1, betAmount.mul(11));
            
            const bet = await rouletteGame.getPlayerBet(player1.address, 1);
            expect(bet.claimed).to.equal(true);
        });
        
        it("Should not allow claiming before VRF is completed", async function () {
            // Open round and place bet
            await rouletteGame.openRound();
            const betAmount = ethers.utils.parseEther("0.1");
            await rouletteGame.connect(player1).placeBet(0, 0, { value: betAmount });
            
            // Close round but don't fulfill VRF
            await ethers.provider.send("evm_increaseTime", [5 * 60]);
            await ethers.provider.send("evm_mine");
            await rouletteGame.closeRound();
            
            await expect(rouletteGame.connect(player1).claimWinnings(1))
                .to.be.revertedWithCustomError(rouletteGame, "VRFNotCompleted");
        });
    });
    
    describe("Owner Functions", function () {
        it("Should allow owner to pause and unpause", async function () {
            await rouletteGame.pause();
            expect(await rouletteGame.paused()).to.equal(true);
            
            await rouletteGame.unpause();
            expect(await rouletteGame.paused()).to.equal(false);
        });
        
        it("Should not allow non-owner to pause", async function () {
            await expect(rouletteGame.connect(player1).pause())
                .to.be.revertedWith("Ownable: caller is not the owner");
        });
        
        it("Should allow owner to withdraw fees", async function () {
            await rouletteGame.openRound();
            await rouletteGame.connect(player1).placeBet(0, 0, { value: ethers.utils.parseEther("0.1") });
            await rouletteGame.connect(player2).placeBet(1, 0, { value: ethers.utils.parseEther("0.1") });
            
            const initialBalance = await ethers.provider.getBalance(owner.address);
            await rouletteGame.withdrawFees();
            const finalBalance = await ethers.provider.getBalance(owner.address);
            
            expect(finalBalance).to.be.gt(initialBalance);
        });
    });
});
