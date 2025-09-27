// Demo Uniswap V2 Clone: Deploy, Add Liquidity, Swap
const { ethers } = require("hardhat");

async function main() {
	const [deployer, user1] = await ethers.getSigners();
	console.log("Deployer:", deployer.address);

	// Deploy WETH
	const WETH9 = await ethers.getContractFactory("WETH9");
	const weth = await WETH9.deploy();
	await weth.waitForDeployment();
	console.log("WETH deployed:", await weth.getAddress());

	// Deploy Factory
	const Factory = await ethers.getContractFactory("UniswapV2Factory");
	const factory = await Factory.deploy(deployer.address);
	await factory.waitForDeployment();
	console.log("Factory deployed:", await factory.getAddress());

	// Deploy Router
	const Router = await ethers.getContractFactory("UniswapV2Router02");
	const router = await Router.deploy(await factory.getAddress(), await weth.getAddress());
	await router.waitForDeployment();
	console.log("Router deployed:", await router.getAddress());

	// Deploy test tokens
	const TestToken = await ethers.getContractFactory("TestToken");
	const tokenA = await TestToken.deploy("Token A", "TKA", ethers.parseEther("1000000"));
	await tokenA.waitForDeployment();
	const tokenB = await TestToken.deploy("Token B", "TKB", ethers.parseEther("1000000"));
	await tokenB.waitForDeployment();

	// Mint tokens to user1
	const mintAmount = ethers.parseEther("50000");
	await tokenA.mint(user1.address, mintAmount);
	await tokenB.mint(user1.address, mintAmount);

	// Add liquidity
	const amountA = ethers.parseEther("10000");
	const amountB = ethers.parseEther("5000");
	await tokenA.approve(await router.getAddress(), amountA);
	await tokenB.approve(await router.getAddress(), amountB);
	await router.addLiquidity(
		await tokenA.getAddress(),
		await tokenB.getAddress(),
		amountA,
		amountB,
		0, 0,
		deployer.address,
		Math.floor(Date.now() / 1000) + 60 * 20
	);
	console.log("Liquidity added to TKA-TKB pool");

	// Swap demo: user1 swaps TKA for TKB
	const swapAmount = ethers.parseEther("1000");
	await tokenA.connect(user1).approve(await router.getAddress(), swapAmount);
	const path = [await tokenA.getAddress(), await tokenB.getAddress()];
	const amounts = await router.getAmountsOut(swapAmount, path);
	const minOut = amounts[1] * 95n / 100n;
	await router.connect(user1).swapExactTokensForTokens(
		swapAmount,
		minOut,
		path,
		user1.address,
		Math.floor(Date.now() / 1000) + 60 * 20
	);
	console.log(`Swapped ${ethers.formatEther(swapAmount)} TKA for TKB (minOut: ${ethers.formatEther(minOut)})`);

	// Check balances
	const balanceA = await tokenA.balanceOf(user1.address);
	const balanceB = await tokenB.balanceOf(user1.address);
	console.log(`User1 balances: TKA=${ethers.formatEther(balanceA)}, TKB=${ethers.formatEther(balanceB)}`);
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
