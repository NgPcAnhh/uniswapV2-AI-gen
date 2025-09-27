const { ethers } = require("hardhat");
const fs = require("fs");

async function main() {
    console.log("🔄 Performing Single-Hop Swap (TKA → TKB)...\n");

    // Load deployments
    if (!fs.existsSync("deployments.json")) {
        console.error("❌ deployments.json not found. Please run previous scripts first!");
        process.exit(1);
    }

    const deployments = JSON.parse(fs.readFileSync("deployments.json", "utf8"));
    const [deployer, user1] = await ethers.getSigners();
    
    // Use user1 for swapping to show it works for different users
    const swapper = user1;
    console.log("Swapper address:", swapper.address);

    // Get contract instances
    const router = await ethers.getContractAt("UniswapV2Router02", deployments.contracts.UniswapV2Router02);
    const tokenA = await ethers.getContractAt("TestToken", deployments.tokens.TKA);
    const tokenB = await ethers.getContractAt("TestToken", deployments.tokens.TKB);

    // Check initial balances
    console.log("📊 Initial Balances:");
    const initialTKA = await tokenA.balanceOf(swapper.address);
    const initialTKB = await tokenB.balanceOf(swapper.address);
    
    console.log(`  TKA: ${ethers.formatEther(initialTKA)}`);
    console.log(`  TKB: ${ethers.formatEther(initialTKB)}`);

    // Swap parameters
    const amountIn = ethers.parseEther("1000"); // Swap 1000 TKA
    const path = [deployments.tokens.TKA, deployments.tokens.TKB];
    const deadline = Math.floor(Date.now() / 1000) + 60 * 20; // 20 minutes

    console.log(`\n🔍 Swap Details:`);
    console.log(`  Amount In: ${ethers.formatEther(amountIn)} TKA`);
    console.log(`  Path: TKA → TKB`);

    // Check if user has enough tokens
    if (initialTKA < amountIn) {
        console.log("\n💰 User doesn't have enough TKA, minting more...");
        await tokenA.mint(swapper.address, amountIn * 2n); // Mint 2x the required amount
        const newBalance = await tokenA.balanceOf(swapper.address);
        console.log(`✅ Minted tokens. New TKA balance: ${ethers.formatEther(newBalance)}`);
    }

    // Get expected output amount
    console.log("\n📈 Calculating expected output...");
    const amounts = await router.getAmountsOut(amountIn, path);
    const expectedOut = amounts[1];
    console.log(`  Expected TKB out: ${ethers.formatEther(expectedOut)}`);

    // Set minimum output (with 2% slippage tolerance)
    const minAmountOut = expectedOut * 98n / 100n;
    console.log(`  Minimum TKB out (2% slippage): ${ethers.formatEther(minAmountOut)}`);

    // Approve tokens
    console.log("\n🔑 Approving tokens for Router...");
    const routerAddress = await router.getAddress();
    await tokenA.connect(swapper).approve(routerAddress, amountIn);
    console.log("✅ TKA approved for Router");

    // Perform the swap
    console.log("\n🔄 Executing swap...");
    const swapTx = await router.connect(swapper).swapExactTokensForTokens(
        amountIn,
        minAmountOut,
        path,
        swapper.address,
        deadline
    );
    
    console.log("⏳ Waiting for transaction confirmation...");
    const receipt = await swapTx.wait();
    console.log("✅ Swap completed! TX:", receipt.hash);

    // Check gas used
    console.log(`⛽ Gas used: ${receipt.gasUsed.toString()}`);

    // Check final balances
    console.log("\n📊 Final Balances:");
    const finalTKA = await tokenA.balanceOf(swapper.address);
    const finalTKB = await tokenB.balanceOf(swapper.address);
    
    console.log(`  TKA: ${ethers.formatEther(finalTKA)}`);
    console.log(`  TKB: ${ethers.formatEther(finalTKB)}`);

    // Calculate changes
    const tkaSpent = initialTKA - finalTKA;
    const tkbReceived = finalTKB - initialTKB;
    
    console.log("\n📈 Swap Results:");
    console.log(`  TKA spent: ${ethers.formatEther(tkaSpent)}`);
    console.log(`  TKB received: ${ethers.formatEther(tkbReceived)}`);
    console.log(`  Effective rate: 1 TKA = ${(Number(ethers.formatEther(tkbReceived)) / Number(ethers.formatEther(tkaSpent))).toFixed(6)} TKB`);

    // Compare with expected
    const difference = tkbReceived - expectedOut;
    console.log(`  Difference from expected: ${ethers.formatEther(difference)} TKB`);
    
    if (difference >= 0) {
        console.log("  ✅ Received expected amount or more");
    } else {
        console.log("  ⚠️  Received less than expected (normal due to price impact)");
    }

    // Check updated pool reserves
    console.log("\n📊 Updated Pool Reserves (TKA-TKB):");
    const pairAddress = deployments.pools["TKA-TKB"].pairAddress;
    const pair = await ethers.getContractAt("UniswapV2Pair", pairAddress);
    const reserves = await pair.getReserves();
    const token0 = await pair.token0();
    
    console.log(`  Token0 (${token0 === deployments.tokens.TKA ? 'TKA' : 'TKB'}): ${ethers.formatEther(reserves[0])}`);
    console.log(`  Token1 (${token0 === deployments.tokens.TKA ? 'TKB' : 'TKA'}): ${ethers.formatEther(reserves[1])}`);

    // Price impact calculation
    const reserveTKA = token0 === deployments.tokens.TKA ? reserves[0] : reserves[1];
    const reserveTKB = token0 === deployments.tokens.TKA ? reserves[1] : reserves[0];
    const priceImpact = (Number(ethers.formatEther(tkaSpent)) / Number(ethers.formatEther(reserveTKA))) * 100;
    console.log(`  Price Impact: ${priceImpact.toFixed(4)}%`);

    console.log("\n🎉 Single-hop swap completed successfully!");
    
    // Log swap summary
    const swapSummary = {
        type: "single-hop",
        path: ["TKA", "TKB"],
        amountIn: ethers.formatEther(amountIn),
        amountOut: ethers.formatEther(tkbReceived),
        txHash: receipt.hash,
        gasUsed: receipt.gasUsed.toString(),
        timestamp: new Date().toISOString()
    };

    console.log("\n📋 Swap Summary:");
    console.log(JSON.stringify(swapSummary, null, 2));
    
    console.log("\n✨ Ready for multi-hop swap!");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("❌ Single-hop swap failed:", error);
        process.exit(1);
    });