const { ethers } = require("hardhat");
const fs = require("fs");

async function main() {
    console.log("🚀 Deploying Uniswap V2 Core Contracts...\n");

    const [deployer] = await ethers.getSigners();
    console.log("Deployer address:", deployer.address);
    console.log("Deployer balance:", ethers.formatEther(await deployer.provider.getBalance(deployer.address)), "ETH\n");

    // Deploy WETH9
    console.log("📦 Deploying WETH9...");
    const WETH9 = await ethers.getContractFactory("WETH9");
    const weth = await WETH9.deploy();
    await weth.waitForDeployment();
    const wethAddress = await weth.getAddress();
    console.log("✅ WETH9 deployed to:", wethAddress);

    // Deploy Factory
    console.log("\n📦 Deploying UniswapV2Factory...");
    const Factory = await ethers.getContractFactory("UniswapV2Factory");
    const factory = await Factory.deploy(deployer.address);
    await factory.waitForDeployment();
    const factoryAddress = await factory.getAddress();
    console.log("✅ UniswapV2Factory deployed to:", factoryAddress);

    // Deploy Router
    console.log("\n📦 Deploying UniswapV2Router02...");
    const Router = await ethers.getContractFactory("UniswapV2Router02");
    const router = await Router.deploy(factoryAddress, wethAddress);
    await router.waitForDeployment();
    const routerAddress = await router.getAddress();
    console.log("✅ UniswapV2Router02 deployed to:", routerAddress);

    // Save deployment addresses
    const deployments = {
        network: "localhost",
        chainId: 31337,
        contracts: {
            WETH9: wethAddress,
            UniswapV2Factory: factoryAddress,
            UniswapV2Router02: routerAddress
        },
        deployer: deployer.address,
        deployedAt: new Date().toISOString()
    };

    fs.writeFileSync("deployments.json", JSON.stringify(deployments, null, 2));
    console.log("\n📄 Deployment addresses saved to deployments.json");

    // Verify contracts are working
    console.log("\n🔍 Verifying contracts...");
    
    // Test WETH
    console.log("Testing WETH...");
    const wethName = await weth.name();
    const wethSymbol = await weth.symbol();
    console.log(`  WETH Name: ${wethName}, Symbol: ${wethSymbol}`);

    // Test Factory
    console.log("Testing Factory...");
    const factoryFeeToSetter = await factory.feeToSetter();
    const allPairsLength = await factory.allPairsLength();
    console.log(`  Factory fee setter: ${factoryFeeToSetter}`);
    console.log(`  Initial pairs count: ${allPairsLength}`);

    // Test Router
    console.log("Testing Router...");
    const routerFactory = await router.factory();
    const routerWETH = await router.WETH();
    console.log(`  Router factory: ${routerFactory}`);
    console.log(`  Router WETH: ${routerWETH}`);

    console.log("\n🎉 Core contracts deployment completed successfully!");
    console.log("\n📋 Summary:");
    console.log("  - WETH9:", wethAddress);
    console.log("  - UniswapV2Factory:", factoryAddress);
    console.log("  - UniswapV2Router02:", routerAddress);
    console.log("\n✨ Ready for token deployment!");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("❌ Deployment failed:", error);
        process.exit(1);
    });