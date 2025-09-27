const { ethers } = require("hardhat");
const fs = require("fs");

async function main() {
    console.log("🏊 Adding Liquidity to Pools...\n");

    // Load deployments
    if (!fs.existsSync("deployments.json")) {
        console.error("❌ deployments.json not found. Please run deploy scripts first!");
        process.exit(1);
    }

    const deployments = JSON.parse(fs.readFileSync("deployments.json", "utf8"));
    const [deployer] = await ethers.getSigners();
    
    console.log("Adding liquidity as:", deployer.address);

    // Get contract instances
    const factory = await ethers.getContractAt("UniswapV2Factory", deployments.contracts.UniswapV2Factory);
    const router = await ethers.getContractAt("UniswapV2Router02", deployments.contracts.UniswapV2Router02);
    
    const tokenA = await ethers.getContractAt("TestToken", deployments.tokens.TKA);
    const tokenB = await ethers.getContractAt("TestToken", deployments.tokens.TKB);
    const tokenC = await ethers.getContractAt("TestToken", deployments.tokens.TKC);

    console.log("\n📊 Initial token balances:");
    const balanceA = await tokenA.balanceOf(deployer.address);
    const balanceB = await tokenB.balanceOf(deployer.address);
    const balanceC = await tokenC.balanceOf(deployer.address);
    
    console.log(`  TKA: ${ethers.formatEther(balanceA)}`);
    console.log(`  TKB: ${ethers.formatEther(balanceB)}`);
    console.log(`  TKC: ${ethers.formatEther(balanceC)}`);

    // Define liquidity amounts
    const liquidityA = ethers.parseEther("50000"); // 50K TKA
    const liquidityB = ethers.parseEther("25000"); // 25K TKB (2:1 ratio)
    const liquidityB2 = ethers.parseEther("30000"); // 30K TKB for TKB-TKC pool
    const liquidityC = ethers.parseEther("15000");  // 15K TKC (2:1 ratio)

    const routerAddress = await router.getAddress();
    const deadline = Math.floor(Date.now() / 1000) + 60 * 20; // 20 minutes from now

    console.log("\n🔑 Approving tokens for Router...");
    
    // Approve tokens for router
    console.log("  Approving TKA...");
    await tokenA.approve(routerAddress, liquidityA);
    
    console.log("  Approving TKB...");
    await tokenB.approve(routerAddress, liquidityB + liquidityB2); // Total for both pools
    
    console.log("  Approving TKC...");
    await tokenC.approve(routerAddress, liquidityC);

    console.log("✅ All tokens approved");

    // Add liquidity for TKA-TKB pool
    console.log("\n🏊 Creating TKA-TKB Pool...");
    console.log(`  Adding ${ethers.formatEther(liquidityA)} TKA`);
    console.log(`  Adding ${ethers.formatEther(liquidityB)} TKB`);
    
    const tx1 = await router.addLiquidity(
        deployments.tokens.TKA,
        deployments.tokens.TKB,
        liquidityA,
        liquidityB,
        0, // amountAMin
        0, // amountBMin
        deployer.address,
        deadline
    );
    
    await tx1.wait();
    console.log("✅ TKA-TKB pool created! TX:", tx1.hash);

    // Get pair address
    const pairAB = await factory.getPair(deployments.tokens.TKA, deployments.tokens.TKB);
    console.log("   Pair address:", pairAB);

    // Add liquidity for TKB-TKC pool
    console.log("\n🏊 Creating TKB-TKC Pool...");
    console.log(`  Adding ${ethers.formatEther(liquidityB2)} TKB`);
    console.log(`  Adding ${ethers.formatEther(liquidityC)} TKC`);
    
    const tx2 = await router.addLiquidity(
        deployments.tokens.TKB,
        deployments.tokens.TKC,
        liquidityB2,
        liquidityC,
        0, // amountBMin
        0, // amountCMin
        deployer.address,
        deadline
    );
    
    await tx2.wait();
    console.log("✅ TKB-TKC pool created! TX:", tx2.hash);

    // Get pair address
    const pairBC = await factory.getPair(deployments.tokens.TKB, deployments.tokens.TKC);
    console.log("   Pair address:", pairBC);

    // Check pool reserves
    console.log("\n📈 Pool Information:");
    
    // TKA-TKB Pool
    const pairABContract = await ethers.getContractAt("UniswapV2Pair", pairAB);
    const reservesAB = await pairABContract.getReserves();
    const token0AB = await pairABContract.token0();
    const token1AB = await pairABContract.token1();
    
    console.log("  TKA-TKB Pool:");
    console.log(`    Token0 (${token0AB === deployments.tokens.TKA ? 'TKA' : 'TKB'}): ${ethers.formatEther(reservesAB[0])}`);
    console.log(`    Token1 (${token1AB === deployments.tokens.TKA ? 'TKA' : 'TKB'}): ${ethers.formatEther(reservesAB[1])}`);
    
    // TKB-TKC Pool
    const pairBCContract = await ethers.getContractAt("UniswapV2Pair", pairBC);
    const reservesBC = await pairBCContract.getReserves();
    const token0BC = await pairBCContract.token0();
    const token1BC = await pairBCContract.token1();
    
    console.log("  TKB-TKC Pool:");
    console.log(`    Token0 (${token0BC === deployments.tokens.TKB ? 'TKB' : 'TKC'}): ${ethers.formatEther(reservesBC[0])}`);
    console.log(`    Token1 (${token1BC === deployments.tokens.TKB ? 'TKB' : 'TKC'}): ${ethers.formatEther(reservesBC[1])}`);

    // Check LP token balances
    const lpBalanceAB = await pairABContract.balanceOf(deployer.address);
    const lpBalanceBC = await pairBCContract.balanceOf(deployer.address);
    
    console.log("\n🎫 LP Token Balances:");
    console.log(`  TKA-TKB LP: ${ethers.formatEther(lpBalanceAB)}`);
    console.log(`  TKB-TKC LP: ${ethers.formatEther(lpBalanceBC)}`);

    // Update deployments with pool info
    deployments.pools = {
        "TKA-TKB": {
            pairAddress: pairAB,
            token0: token0AB,
            token1: token1AB,
            reserves0: ethers.formatEther(reservesAB[0]),
            reserves1: ethers.formatEther(reservesAB[1])
        },
        "TKB-TKC": {
            pairAddress: pairBC,
            token0: token0BC,
            token1: token1BC,
            reserves0: ethers.formatEther(reservesBC[0]),
            reserves1: ethers.formatEther(reservesBC[1])
        }
    };

    fs.writeFileSync("deployments.json", JSON.stringify(deployments, null, 2));

    console.log("\n🎉 Liquidity addition completed successfully!");
    console.log("📄 Pool information saved to deployments.json");
    
    // Check total number of pairs
    const allPairsLength = await factory.allPairsLength();
    console.log(`\n📊 Total pairs created: ${allPairsLength}`);
    
    console.log("\n✨ Ready for swapping!");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("❌ Adding liquidity failed:", error);
        process.exit(1);
    });