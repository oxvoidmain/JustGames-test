const hre = require("hardhat");

async function main() {
  // await hre.run("verify:verify", {
  //   address: "0x9F9A4E3f8EC29D9eb2081f9e95D46CBd6fc2e7F0",
  //   constructorArguments: [],
  //   contract: "contracts/Mock/Usdc.sol:USDC",
  // });

  await hre.run("verify:verify", {
    address: "0xdDe2FD051A75b8a4B7F00Ff167873F05B4955416",
    constructorArguments: [
      "Covault TradeFi",
      "vCTF",
      "0x9F9A4E3f8EC29D9eb2081f9e95D46CBd6fc2e7F0",
      "0x42BD10AEbf515d7fa100416bD4af30c4D3185c7f",
    ],
  });
  // await hre.run("verify:verify", {
  //   address: "0xe80a37F73208C2dA05AdAbBFB093Ad2A1Ef001B1",
  //   constructorArguments: [
  //     "0xAc533B8ECEbf91620F4b96224271F7455fc77b50",
  //     "0x839ED7cA8b25CAC3813bD36a8FD7A643DE8feCC3",
  //     "0x",
  //   ],
  //   contract: "contracts/MonsterProxy.sol:MonsterProxy",
  // });
  // await hre.run("verify:verify", {
  //   address: "0xbe5c506AE7b6D73E8dADF923fb5F1f04Dd908FBE",
  //   constructorArguments: [
  //     [],
  //     [],
  //     [],
  //   ],
  // });
  // await hre.run("verify:verify", {
  //   address: "0xF2C38Ec763171D74349008B6F48b439A91d0a0c4",
  //   constructorArguments: [
  //     8,
  //     "eth",
  //     1,
  //     "250000000000",
  //     1,
  //     0,
  //     1727163478,
  //     "250000000000",
  //   ],
  // });

  // NFT Auction
  // await hre.run("verify:verify", {
  //   address: "0xe53d4C1169eC96916B79F38347A720Fab0c104A3",
  //   constructorArguments: [],
  // });
  // await hre.run("verify:verify", {
  //   address: "0xBd53AD156aaE4e7603005631FECFE36dAeD428Cf",
  //   constructorArguments: [
  //     "0xa8b4c64e14F0B20431476EE159069861f0b66968",
  //     "0x839ED7cA8b25CAC3813bD36a8FD7A643DE8feCC3",
  //     "0x",
  //   ],
  //   contract: "contracts/NFTAuction.sol:NFTAuction",
  // });
}
main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
