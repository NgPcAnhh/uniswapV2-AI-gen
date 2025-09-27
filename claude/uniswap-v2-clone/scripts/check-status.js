// Script kiểm tra trạng thái pool, token, LP
const { ethers } = require("hardhat");

async function main() {
	// Địa chỉ các contract cần kiểm tra (cập nhật lại nếu cần)
	// Ví dụ: lấy từ file .env hoặc hardcode
	// const factoryAddress = "...";
	// const routerAddress = "...";
	// const tokenAAddress = "...";
	// const tokenBAddress = "...";

	// Demo: deploy lại để kiểm tra
	const [deployer, user1] = await ethers.getSigners();
	const WETH9 = await ethers.getContractFactory("WETH9");
	const weth = await WETH9.deploy();
	await weth.waitForDeployment();
	const Factory = await ethers.getContractFactory("UniswapV2Factory");
	const factory = await Factory.deploy(deployer.address);
	await factory.waitForDeployment();
	const Router = await ethers.getContractFactory("UniswapV2Router02");
	const router = await Router.deploy(await factory.getAddress(), await weth.getAddress());
	await router.waitForDeployment();
	const TestToken = await ethers.getContractFactory("TestToken");
	const tokenA = await TestToken.deploy("Token A", "TKA", ethers.parseEther("1000000"));
	await tokenA.waitForDeployment();
	const tokenB = await TestToken.deploy("Token B", "TKB", ethers.parseEther("1000000"));
	await tokenB.waitForDeployment();

	// Add liquidity
	await tokenA.approve(await router.getAddress(), ethers.parseEther("10000"));
	await tokenB.approve(await router.getAddress(), ethers.parseEther("5000"));
	await router.addLiquidity(
		await tokenA.getAddress(),
		await tokenB.getAddress(),
		ethers.parseEther("10000"),
		ethers.parseEther("5000"),
		0, 0,
		deployer.address,
		Math.floor(Date.now() / 1000) + 60 * 20
	);

	// Lấy địa chỉ pool
	const pairAddress = await factory.getPair(await tokenA.getAddress(), await tokenB.getAddress());
	const pair = await ethers.getContractAt("UniswapV2Pair", pairAddress);

	// Truy vấn trạng thái pool
	const reserves = await pair.getReserves();
	console.log(`Pool TKA-TKB: Reserves TKA=${ethers.formatEther(reserves[0])}, TKB=${ethers.formatEther(reserves[1])}`);

	// Truy vấn số dư token
	const balanceA = await tokenA.balanceOf(deployer.address);
	const balanceB = await tokenB.balanceOf(deployer.address);
	console.log(`Deployer balances: TKA=${ethers.formatEther(balanceA)}, TKB=${ethers.formatEther(balanceB)}`);

	// Truy vấn số dư LP token
	const lpBalance = await pair.balanceOf(deployer.address);
	console.log(`Deployer LP token balance: ${ethers.formatEther(lpBalance)}`);
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
