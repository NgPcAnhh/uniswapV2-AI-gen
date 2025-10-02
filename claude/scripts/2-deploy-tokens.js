const { ethers } = require("hardhat");
const fs = require("fs");

async function main() {
    console.log("🪙 Deploying Test Tokens...\n");

    // Check if core contracts are deployed
    if (!fs.existsSync("deployments.json")) {
        console.error("❌ deployments.json not found. Please run 1-deploy-core.js first!");
        process.exit(1);
    }

    const deployments = JSON.parse(fs.readFileSync("deployments.json", "utf8"));
    
    const [deployer, user1, user2] = await ethers.getSigners();
    console.log("Deployer address:", deployer.address);
    console.log("User1 address:", user1.address);
    console.log("User2 address:", user2.address);

    // Token configurations
    const tokens = [
        { name: "Token A", symbol: "TKA", supply: "1000000" }, // 1M tokens
        { name: "Token B", symbol: "TKB", supply: "1000000" }, // 1M tokens
        { name: "Token C", symbol: "TKC", supply: "1000000" }, // 1M tokens
        { name: "Token D", symbol: "TKD", supply: "1000000" }, // 1M tokens
        { name: "Token E", symbol: "TKE", supply: "1000000" }  // 1M tokens
    ];

    const deployedTokens = {};
    const TestToken = await ethers.getContractFactory("TestToken");
    
    // Add multiple dummy deployments to shift contract addresses and avoid conflicts
    for (let i = 0; i < 5; i++) {
        const dummyToken = await TestToken.deploy(`Dummy${i}`, `DUMMY${i}`, ethers.parseEther("1"));
        await dummyToken.waitForDeployment();
        console.log(`🗑️ Dummy${i} token deployed:`, await dummyToken.getAddress());
    }

    for (const tokenConfig of tokens) {
        console.log(`\n📦 Deploying ${tokenConfig.name} (${tokenConfig.symbol})...`);
        
        const initialSupply = ethers.parseEther(tokenConfig.supply);
        const token = await TestToken.deploy(
            tokenConfig.name,
            tokenConfig.symbol,
            initialSupply
        );
        
        await token.waitForDeployment();
        const tokenAddress = await token.getAddress();
        
        console.log(`✅ ${tokenConfig.symbol} deployed to: ${tokenAddress}`);
        console.log(`   Initial supply: ${tokenConfig.supply} tokens`);
        
        deployedTokens[tokenConfig.symbol] = tokenAddress;

        // Mint additional tokens to test users for demo purposes
        console.log(`💰 Minting tokens to test users...`);
        const mintAmount = ethers.parseEther("10000"); // 10K tokens each
        
        await token.mint(user1.address, mintAmount);
        await token.mint(user2.address, mintAmount);
        
        console.log(`   Minted ${ethers.formatEther(mintAmount)} ${tokenConfig.symbol} to ${user1.address}`);
        console.log(`   Minted ${ethers.formatEther(mintAmount)} ${tokenConfig.symbol} to ${user2.address}`);

        // Check balances
        const deployerBalance = await token.balanceOf(deployer.address);
        const user1Balance = await token.balanceOf(user1.address);
        const user2Balance = await token.balanceOf(user2.address);
        
        console.log(`   Balances:`);
        console.log(`     Deployer: ${ethers.formatEther(deployerBalance)} ${tokenConfig.symbol}`);
        console.log(`     User1: ${ethers.formatEther(user1Balance)} ${tokenConfig.symbol}`);
        console.log(`     User2: ${ethers.formatEther(user2Balance)} ${tokenConfig.symbol}`);
    }

    // Update deployments.json
    deployments.tokens = deployedTokens;
    deployments.users = {
        deployer: deployer.address,
        user1: user1.address,
        user2: user2.address
    };

    fs.writeFileSync("deployments.json", JSON.stringify(deployments, null, 2));
    console.log("\n📄 Token addresses saved to deployments.json");

    console.log("\n🎉 Token deployment completed successfully!");
    console.log("\n📋 Summary:");
    Object.entries(deployedTokens).forEach(([symbol, address]) => {
        console.log(`  - ${symbol}: ${address}`);
    });
    
    console.log("\n✨ Ready for liquidity provision!");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("❌ Token deployment failed:", error);
        process.exit(1);
    });