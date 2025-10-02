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
    
    const tokenSymbols = ["TKA", "TKB", "TKC", "TKD", "TKE"];
    const tokenContracts = {};

    for (const symbol of tokenSymbols) {
        if (!deployments.tokens[symbol]) {
            console.error(`❌ Token ${symbol} not found in deployments.json. Please redeploy tokens.`);
            process.exit(1);
        }
        const addr = deployments.tokens[symbol];
        // Verify contract code exists at token address
        const code = await ethers.provider.getCode(addr);
        if (code === '0x') {
            console.error(`❌ No contract code at ${symbol} address: ${addr}`);
            process.exit(1);
        }
        tokenContracts[symbol] = await ethers.getContractAt("TestToken", addr);
    }

    console.log("\n📊 Initial token balances:");
    for (const symbol of tokenSymbols) {
        try {
            const balance = await tokenContracts[symbol].balanceOf(deployer.address);
            console.log(`  ${symbol}: ${ethers.formatEther(balance)}`);
        } catch (err) {
            console.error(`❌ Error reading balance for ${symbol} at ${deployments.tokens[symbol]}:`, err);
            process.exit(1);
        }
    }

    const poolsConfig = [
        { symbolA: "TKA", symbolB: "TKB", amountA: "50000", amountB: "25000" },
        { symbolA: "TKA", symbolB: "TKC", amountA: "40000", amountB: "65000" },
        { symbolA: "TKB", symbolB: "TKD", amountA: "35000", amountB: "20000" },
        { symbolA: "TKC", symbolB: "TKD", amountA: "45000", amountB: "15000" },
        { symbolA: "TKD", symbolB: "TKE", amountA: "28000", amountB: "50000" },
        { symbolA: "TKB", symbolB: "TKE", amountA: "22000", amountB: "42000" }
    ];

    const routerAddress = await router.getAddress();
    const deadline = Math.floor(Date.now() / 1000) + 60 * 20; // 20 minutes from now

    const approvalTotals = {};
    for (const pool of poolsConfig) {
        const amountAWei = ethers.parseEther(pool.amountA);
        const amountBWei = ethers.parseEther(pool.amountB);
        pool.amountAWei = amountAWei;
        pool.amountBWei = amountBWei;

        approvalTotals[pool.symbolA] = (approvalTotals[pool.symbolA] ?? 0n) + amountAWei;
        approvalTotals[pool.symbolB] = (approvalTotals[pool.symbolB] ?? 0n) + amountBWei;
    }

    console.log("\n🔑 Approving tokens for Router...");
    for (const symbol of tokenSymbols) {
        const total = approvalTotals[symbol] ?? 0n;
        if (total === 0n) {
            continue;
        }
        console.log(`  Approving ${symbol} for ${ethers.formatEther(total)} tokens...`);
        await tokenContracts[symbol].approve(routerAddress, total);
    }
    console.log("✅ All tokens approved");

    const poolsData = {};

    for (const pool of poolsConfig) {
        const pairLabel = `${pool.symbolA}-${pool.symbolB}`;
        console.log(`\n🏊 Creating ${pairLabel} Pool...`);
        console.log(`  Adding ${pool.amountA} ${pool.symbolA}`);
        console.log(`  Adding ${pool.amountB} ${pool.symbolB}`);

        const tx = await router.addLiquidity(
            deployments.tokens[pool.symbolA],
            deployments.tokens[pool.symbolB],
            pool.amountAWei,
            pool.amountBWei,
            0,
            0,
            deployer.address,
            deadline
        );

        await tx.wait();
        console.log(`✅ ${pairLabel} pool created! TX:`, tx.hash);

        const pairAddress = await factory.getPair(deployments.tokens[pool.symbolA], deployments.tokens[pool.symbolB]);
        console.log("   Pair address:", pairAddress);

        const pairContract = await ethers.getContractAt("UniswapV2Pair", pairAddress);
        const reserves = await pairContract.getReserves();
        const token0 = await pairContract.token0();
        const token1 = await pairContract.token1();

        const token0Symbol = token0.toLowerCase() === deployments.tokens[pool.symbolA].toLowerCase() ? pool.symbolA : pool.symbolB;
        const token1Symbol = token0Symbol === pool.symbolA ? pool.symbolB : pool.symbolA;

        console.log("   Reserves:");
        console.log(`     ${token0Symbol}: ${ethers.formatEther(reserves[0])}`);
        console.log(`     ${token1Symbol}: ${ethers.formatEther(reserves[1])}`);

        const lpBalance = await pairContract.balanceOf(deployer.address);
        console.log(`   LP Tokens minted: ${ethers.formatEther(lpBalance)}`);

        poolsData[pairLabel] = {
            pairAddress,
            tokenSymbols: [pool.symbolA, pool.symbolB],
            token0,
            token1,
            reserves0: ethers.formatEther(reserves[0]),
            reserves1: ethers.formatEther(reserves[1])
        };
    }

    deployments.pools = poolsData;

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