const { ethers } = require("hardhat");
const fs = require("fs");

async function main() {
    console.log("🔄🔄 Performing Multi-Hop Swap (TKA → TKB → TKC)...\n");

    // Load deployments
    if (!fs.existsSync("deployments.json")) {
        console.error("❌ deployments.json not found. Please run previous scripts first!");
        process.exit(1);
    }

    const deployments = JSON.parse(fs.readFileSync("deployments.json", "utf8"));
    const [deployer, user1, user2] = await ethers.getSigners();
    
    // Use user2 for multi-hop swapping
    const swapper = user2;
    console.log("Swapper address:", swapper.address);

    // Get contract instances
    const router = await ethers.getContractAt("UniswapV2Router02", deployments.contracts.UniswapV2Router02);
    const tokenA = await ethers.getContractAt("TestToken", deployments.tokens.TKA);
    const tokenB = await ethers.getContractAt("TestToken", deployments.tokens.TKB);
    const tokenC = await ethers.getContractAt("TestToken", deployments.tokens.TKC);

    // Check initial balances
    console.log("📊 Initial Balances:");
    const initialTKA = await tokenA.balanceOf(swapper.address);
    const initialTKB = await tokenB.balanceOf(swapper.address);
    const initialTKC = await tokenC.balanceOf(swapper.address);
    
    console.log(`  TKA: ${ethers.formatEther(initialTKA)}`);
    console.log(`  TKB: ${ethers.formatEther(initialTKB)}`);
    console.log(`  TKC: ${ethers.formatEther(initialTKC)}`);

    // Multi-hop swap parameters
    const amountIn = ethers.parseEther("2000"); // Swap 2000 TKA
    const path = [
        deployments.tokens.TKA, // Start with TKA
        deployments.tokens.TKB, // Go through TKB (intermediate)
        deployments.tokens.TKC  // End with TKC
    ];
    const deadline = Math.floor(Date.now() / 1000) + 60 * 20; // 20 minutes

    console.log(`\n🔍 Multi-Hop Swap Details:`);
    console.log(`  Amount In: ${ethers.formatEther(amountIn)} TKA`);
    console.log(`  Path: TKA → TKB → TKC`);
    console.log(`  Hops: 2 (through ${path.length - 1} intermediate pools)`);

    // Check if user has enough tokens
    if (initialTKA < amountIn) {
        console.log("\n💰 User doesn't have enough TKA, minting more...");
        await tokenA.mint(swapper.address, amountIn * 2n);
        const newBalance = await tokenA.balanceOf(swapper.address);
        console.log(`✅ Minted tokens. New TKA balance: ${ethers.formatEther(newBalance)}`);
    }

    // Get expected output amounts for each step
    console.log("\n📈 Calculating multi-hop route...");
    const amounts = await router.getAmountsOut(amountIn, path);
    
    console.log("  Expected amounts at each step:");
    console.log(`    Start: ${ethers.formatEther(amounts[0])} TKA`);
    console.log(`    After hop 1: ${ethers.formatEther(amounts[1])} TKB`);
    console.log(`    Final output: ${ethers.formatEther(amounts[2])} TKC`);

    const expectedFinalOut = amounts[amounts.length - 1];
    
    // Calculate individual hop rates
    const hop1Rate = Number(ethers.formatEther(amounts[1])) / Number(ethers.formatEther(amounts[0]));
    const hop2Rate = Number(ethers.formatEther(amounts[2])) / Number(ethers.formatEther(amounts[1]));
    const overallRate = Number(ethers.formatEther(amounts[2])) / Number(ethers.formatEther(amounts[0]));
    
    console.log("  Exchange rates:");
    console.log(`    TKA → TKB: 1 TKA = ${hop1Rate.toFixed(6)} TKB`);
    console.log(`    TKB → TKC: 1 TKB = ${hop2Rate.toFixed(6)} TKC`);
    console.log(`    Overall: 1 TKA = ${overallRate.toFixed(6)} TKC`);

    // Set minimum output (with 3% slippage tolerance for multi-hop)
    const minAmountOut = expectedFinalOut * 97n / 100n;
    console.log(`  Minimum TKC out (3% slippage): ${ethers.formatEther(minAmountOut)}`);

    // Check pool states before swap
    console.log("\n📊 Pool States Before Swap:");
    
    // TKA-TKB Pool
    const pairAB = await ethers.getContractAt("UniswapV2Pair", deployments.pools["TKA-TKB"].pairAddress);
    const reservesAB = await pairAB.getReserves();
    const token0AB = await pairAB.token0();
    
    console.log("  TKA-TKB Pool:");
    console.log(`    ${token0AB === deployments.tokens.TKA ? 'TKA' : 'TKB'}: ${ethers.formatEther(reservesAB[0])}`);
    console.log(`    ${token0AB === deployments.tokens.TKA ? 'TKB' : 'TKA'}: ${ethers.formatEther(reservesAB[1])}`);

    // TKB-TKC Pool  
    const pairBC = await ethers.getContractAt("UniswapV2Pair", deployments.pools["TKB-TKC"].pairAddress);
    const reservesBC = await pairBC.getReserves();
    const token0BC = await pairBC.token0();
    
    console.log("  TKB-TKC Pool:");
    console.log(`    ${token0BC === deployments.tokens.TKB ? 'TKB' : 'TKC'}: ${ethers.formatEther(reservesBC[0])}`);
    console.log(`    ${token0BC === deployments.tokens.TKB ? 'TKC' : 'TKB'}: ${ethers.formatEther(reservesBC[1])}`);

    // Approve tokens
    console.log("\n🔑 Approving tokens for Router...");
    const routerAddress = await router.getAddress();
    await tokenA.connect(swapper).approve(routerAddress, amountIn);
    console.log("✅ TKA approved for Router");

    // Perform the multi-hop swap
    console.log("\n🔄🔄 Executing multi-hop swap...");
    console.log("  This will perform 2 swaps in sequence:");
    console.log("  1. TKA → TKB in TKA-TKB pool");
    console.log("  2. TKB → TKC in TKB-TKC pool");
    
    const swapTx = await router.connect(swapper).swapExactTokensForTokens(
        amountIn,
        minAmountOut,
        path,
        swapper.address,
        deadline
    );
    
    console.log("⏳ Waiting for transaction confirmation...");
    const receipt = await swapTx.wait();
    console.log("✅ Multi-hop swap completed! TX:", receipt.hash);

    // Check gas used (multi-hop should use more gas)
    console.log(`⛽ Gas used: ${receipt.gasUsed.toString()}`);

    // Check final balances
    console.log("\n📊 Final Balances:");
    const finalTKA = await tokenA.balanceOf(swapper.address);
    const finalTKB = await tokenB.balanceOf(swapper.address);
    const finalTKC = await tokenC.balanceOf(swapper.address);
    
    console.log(`  TKA: ${ethers.formatEther(finalTKA)}`);
    console.log(`  TKB: ${ethers.formatEther(finalTKB)}`);
    console.log(`  TKC: ${ethers.formatEther(finalTKC)}`);

    // Calculate changes
    const tkaSpent = initialTKA - finalTKA;
    const tkbChange = finalTKB - initialTKB; // Should be ~0 (intermediate token)
    const tkcReceived = finalTKC - initialTKC;
    
    console.log("\n📈 Multi-Hop Swap Results:");
    console.log(`  TKA spent: ${ethers.formatEther(tkaSpent)}`);
    console.log(`  TKB net change: ${ethers.formatEther(tkbChange)} (should be ~0)`);
    console.log(`  TKC received: ${ethers.formatEther(tkcReceived)}`);
    console.log(`  Overall rate: 1 TKA = ${(Number(ethers.formatEther(tkcReceived)) / Number(ethers.formatEther(tkaSpent))).toFixed(6)} TKC`);

    // Compare with expected
    const difference = tkcReceived - expectedFinalOut;
    console.log(`  Difference from expected: ${ethers.formatEther(difference)} TKC`);
    
    if (difference >= 0) {
        console.log("  ✅ Received expected amount or more");
    } else {
        console.log("  ⚠️  Received less than expected (normal due to price impact)");
    }

    // Check updated pool reserves
    console.log("\n📊 Updated Pool States After Swap:");
    
    const newReservesAB = await pairAB.getReserves();
    console.log("  TKA-TKB Pool:");
    console.log(`    ${token0AB === deployments.tokens.TKA ? 'TKA' : 'TKB'}: ${ethers.formatEther(newReservesAB[0])}`);
    console.log(`    ${token0AB === deployments.tokens.TKA ? 'TKB' : 'TKA'}: ${ethers.formatEther(newReservesAB[1])}`);
    
    const newReservesBC = await pairBC.getReserves();
    console.log("  TKB-TKC Pool:");
    console.log(`    ${token0BC === deployments.tokens.TKB ? 'TKB' : 'TKC'}: ${ethers.formatEther(newReservesBC[0])}`);
    console.log(`    ${token0BC === deployments.tokens.TKB ? 'TKC' : 'TKB'}: ${ethers.formatEther(newReservesBC[1])}`);

    // Calculate price impact for each hop
    const reserveTKA = token0AB === deployments.tokens.TKA ? reservesAB[0] : reservesAB[1];
    const reserveTKB_pool1 = token0AB === deployments.tokens.TKA ? reservesAB[1] : reservesAB[0];
    const reserveTKB_pool2 = token0BC === deployments.tokens.TKB ? reservesBC[0] : reservesBC[1];
    
    const priceImpactHop1 = (Number(ethers.formatEther(tkaSpent)) / Number(ethers.formatEther(reserveTKA))) * 100;
    const intermediateTKB = amounts[1];
    const priceImpactHop2 = (Number(ethers.formatEther(intermediateTKB)) / Number(ethers.formatEther(reserveTKB_pool2))) * 100;
    
    console.log("\n📉 Price Impact Analysis:");
    console.log(`  Hop 1 (TKA→TKB): ${priceImpactHop1.toFixed(4)}%`);
    console.log(`  Hop 2 (TKB→TKC): ${priceImpactHop2.toFixed(4)}%`);
    console.log(`  Combined impact: ~${(priceImpactHop1 + priceImpactHop2).toFixed(4)}%`);

    console.log("\n🎉 Multi-hop swap completed successfully!");
    
    // Log comprehensive swap summary
    const swapSummary = {
        type: "multi-hop",
        path: ["TKA", "TKB", "TKC"],
        hops: 2,
        amountIn: ethers.formatEther(amountIn),
        intermediateAmounts: amounts.map(amt => ethers.formatEther(amt)),
        finalAmountOut: ethers.formatEther(tkcReceived),
        exchangeRates: {
            hop1: `1 TKA = ${hop1Rate.toFixed(6)} TKB`,
            hop2: `1 TKB = ${hop2Rate.toFixed(6)} TKC`, 
            overall: `1 TKA = ${overallRate.toFixed(6)} TKC`
        },
        priceImpact: {
            hop1: `${priceImpactHop1.toFixed(4)}%`,
            hop2: `${priceImpactHop2.toFixed(4)}%`,
            combined: `${(priceImpactHop1 + priceImpactHop2).toFixed(4)}%`
        },
        txHash: receipt.hash,
        gasUsed: receipt.gasUsed.toString(),
        timestamp: new Date().toISOString()
    };

    console.log("\n📋 Multi-Hop Swap Summary:");
    console.log(JSON.stringify(swapSummary, null, 2));
    
    console.log("\n✨ All demos completed successfully!");
    console.log("🎯 Your Uniswap V2 clone is fully functional!");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("❌ Multi-hop swap failed:", error);
        process.exit(1);
    });