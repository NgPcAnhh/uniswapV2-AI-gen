const { ethers } = require("hardhat");
const fs = require("fs");

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying contracts with the account:", deployer.address);

  // Deploy Factory
  const Factory = await ethers.getContractFactory("UniswapV2Factory");
  const factory = await Factory.deploy(deployer.address);
  await factory.waitForDeployment();
  console.log("UniswapV2Factory deployed to:", await factory.getAddress());

  // Deploy WETH
  const WETH = await ethers.getContractFactory("WETH9");
  const weth = await WETH.deploy();
  await weth.waitForDeployment();
  console.log("WETH9 deployed to:", await weth.getAddress());

  // Deploy Router
  const Router = await ethers.getContractFactory("UniswapV2Router02");
  const router = await Router.deploy(await factory.getAddress(), await weth.getAddress());
  await router.waitForDeployment();
  console.log("UniswapV2Router02 deployed to:", await router.getAddress());

  // Deploy ERC20 Tokens
  const initialSupply = ethers.parseUnits("1000000", 18); // 1 million tokens
  const ERC20 = await ethers.getContractFactory("TestERC20");
  
  const tokenA = await ERC20.deploy("Token A", "TKNA", initialSupply);
  await tokenA.waitForDeployment();
  console.log("TokenA deployed to:", await tokenA.getAddress());

  const tokenB = await ERC20.deploy("Token B", "TKNB", initialSupply);
  await tokenB.waitForDeployment();
  console.log("TokenB deployed to:", await tokenB.getAddress());

  const tokenC = await ERC20.deploy("Token C", "TKNC", initialSupply);
  await tokenC.waitForDeployment();
  console.log("TokenC deployed to:", await tokenC.getAddress());

  // Save contract addresses
  const deployments = {
    factory: await factory.getAddress(),
    weth: await weth.getAddress(),
    router: await router.getAddress(),
    tokenA: await tokenA.getAddress(),
    tokenB: await tokenB.getAddress(),
    tokenC: await tokenC.getAddress(),
  };

  fs.writeFileSync("deployments.json", JSON.stringify(deployments, null, 2));
  console.log("\nDeployment addresses saved to deployments.json");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
