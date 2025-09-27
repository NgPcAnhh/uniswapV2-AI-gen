const { ethers } = require("hardhat");
const deployments = require("../deployments.json");

async function main() {
  const [signer] = await ethers.getSigners();
  console.log("Adding liquidity with account:", signer.address);

  const routerAddress = deployments.router;
  const tokenAAddress = deployments.tokenA;
  const tokenBAddress = deployments.tokenB;
  const tokenCAddress = deployments.tokenC;

  const router = await ethers.getContractAt("UniswapV2Router02", routerAddress);
  const tokenA = await ethers.getContractAt("TestERC20", tokenAAddress);
  const tokenB = await ethers.getContractAt("TestERC20", tokenBAddress);
  const tokenC = await ethers.getContractAt("TestERC20", tokenCAddress);

  const amountA = ethers.parseUnits("10000", 18); // 10,000 Token A
  const amountB = ethers.parseUnits("10000", 18); // 10,000 Token B
  const amountC = ethers.parseUnits("20000", 18); // 20,000 Token C

  // Approve router to spend tokens
  console.log("Approving router to spend tokens...");
  await (await tokenA.approve(routerAddress, ethers.MaxUint256)).wait();
  await (await tokenB.approve(routerAddress, ethers.MaxUint256)).wait();
  await (await tokenC.approve(routerAddress, ethers.MaxUint256)).wait();
  console.log("Approval successful.");

  const deadline = Math.floor(Date.now() / 1000) + 60 * 20; // 20 minutes from now

  // --- Create Pool A-B ---
  console.log("\nAdding liquidity for TokenA-TokenB pool...");
  const tx1 = await router.addLiquidity(
    tokenAAddress,
    tokenBAddress,
    amountA,
    amountB,
    0, // amountAMin
    0, // amountBMin
    signer.address,
    deadline
  );
  await tx1.wait();
  console.log("Liquidity added for TokenA-TokenB. Tx hash:", tx1.hash);

  // --- Create Pool B-C ---
  console.log("\nAdding liquidity for TokenB-TokenC pool...");
  const tx2 = await router.addLiquidity(
    tokenBAddress,
    tokenCAddress,
    amountB, // Using another 10k of TokenB
    amountC,
    0,
    0,
    signer.address,
    deadline
  );
  await tx2.wait();
  console.log("Liquidity added for TokenB-TokenC. Tx hash:", tx2.hash);

  const factory = await ethers.getContractAt("IUniswapV2Factory", deployments.factory);
  const pairABAddress = await factory.getPair(tokenAAddress, tokenBAddress);
  const pairBCAddress = await factory.getPair(tokenBAddress, tokenCAddress);

  console.log(`\nPool A-B address: ${pairABAddress}`);
  console.log(`Pool B-C address: ${pairBCAddress}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
