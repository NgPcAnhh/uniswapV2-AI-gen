const { ethers } = require("hardhat");
const fs = require("fs");

const START_SYMBOL = "TKA";
const TARGET_SYMBOL = "TKE";
const INPUT_AMOUNT = "2000";
const SLIPPAGE_PERCENT = 3n;

function buildGraph(pools) {
    const graph = {};
    for (const [key, data] of Object.entries(pools)) {
        const symbols = data?.tokenSymbols ?? key.split("-");
        if (!symbols || symbols.length !== 2) continue;
        const [a, b] = symbols;
        if (!graph[a]) graph[a] = new Set();
        if (!graph[b]) graph[b] = new Set();
        graph[a].add(b);
        graph[b].add(a);
    }
    return graph;
}

function findAllPaths(graph, start, target, maxDepth) {
    const results = [];
    const visited = new Set([start]);

    function dfs(current, path) {
        if (path.length > maxDepth) return;
        if (current === target && path.length > 1) {
            results.push([...path]);
            return;
        }
        for (const neighbor of graph[current] || []) {
            if (visited.has(neighbor)) continue;
            visited.add(neighbor);
            path.push(neighbor);
            dfs(neighbor, path);
            path.pop();
            visited.delete(neighbor);
        }
    }

    dfs(start, [start]);
    return results;
}

function findPoolEntry(pools, tokenA, tokenB) {
    return pools[`${tokenA}-${tokenB}`] || pools[`${tokenB}-${tokenA}`];
}

function formatRoute(symbols) {
    return symbols.join(" → ");
}

async function getPoolSnapshot(pairAddress, deployments, symbolA, symbolB) {
    const pair = await ethers.getContractAt("UniswapV2Pair", pairAddress);
    const [reserve0, reserve1] = await pair.getReserves();
    const token0 = await pair.token0();
    const token1 = await pair.token1();

    const addrA = deployments.tokens[symbolA].toLowerCase();
    const token0Symbol = token0.toLowerCase() === addrA ? symbolA : symbolB;
    const token1Symbol = token0Symbol === symbolA ? symbolB : symbolA;

    return {
        pair,
        token0,
        token1,
        token0Symbol,
        token1Symbol,
        reserve0,
        reserve1,
        formatted: {
            [token0Symbol]: ethers.formatEther(reserve0),
            [token1Symbol]: ethers.formatEther(reserve1)
        }
    };
}

async function main() {
    console.log("🔄🔄 Dynamic Multi-Hop Swap (Best Route Finder)\n");

    if (!fs.existsSync("deployments.json")) {
        console.error("❌ deployments.json not found. Please run deploy scripts first!");
        process.exit(1);
    }

    const deployments = JSON.parse(fs.readFileSync("deployments.json", "utf8"));
    const [deployer, user1, user2] = await ethers.getSigners();
    const swapper = user2;

    console.log("Swapper address:", swapper.address);

    const router = await ethers.getContractAt("UniswapV2Router02", deployments.contracts.UniswapV2Router02);

    const tokenSymbols = Object.keys(deployments.tokens || {});
    if (!tokenSymbols.includes(START_SYMBOL) || !tokenSymbols.includes(TARGET_SYMBOL)) {
        console.error(`❌ Missing required tokens (${START_SYMBOL}, ${TARGET_SYMBOL}) in deployments.json.`);
        process.exit(1);
    }

    const tokenContracts = {};
    for (const symbol of tokenSymbols) {
        tokenContracts[symbol] = await ethers.getContractAt("TestToken", deployments.tokens[symbol]);
    }

    console.log("\n📊 Initial Balances:");
    const initialBalances = {};
    for (const symbol of [START_SYMBOL, TARGET_SYMBOL]) {
        const balance = await tokenContracts[symbol].balanceOf(swapper.address);
        initialBalances[symbol] = balance;
        console.log(`  ${symbol}: ${ethers.formatEther(balance)}`);
    }

    const amountIn = ethers.parseEther(INPUT_AMOUNT);
    let startBalanceBefore = initialBalances[START_SYMBOL];
    if (startBalanceBefore < amountIn) {
        console.log(`\n💰 ${START_SYMBOL} balance insufficient. Minting extra tokens for swapper...`);
        await tokenContracts[START_SYMBOL].mint(swapper.address, amountIn * 2n);
        startBalanceBefore = await tokenContracts[START_SYMBOL].balanceOf(swapper.address);
        initialBalances[START_SYMBOL] = startBalanceBefore;
        console.log(`✅ New ${START_SYMBOL} balance: ${ethers.formatEther(startBalanceBefore)}`);
    }

    const graph = buildGraph(deployments.pools || {});
    if (!graph[START_SYMBOL] || !graph[TARGET_SYMBOL]) {
        console.error("❌ Graph missing start or target token connectivity. Please ensure pools are created.");
        process.exit(1);
    }

    const candidatePaths = findAllPaths(graph, START_SYMBOL, TARGET_SYMBOL, tokenSymbols.length);
    if (candidatePaths.length === 0) {
        console.error(`❌ No available route found from ${START_SYMBOL} to ${TARGET_SYMBOL}.`);
        process.exit(1);
    }

    console.log(`\n🧭 Found ${candidatePaths.length} candidate route(s) from ${START_SYMBOL} to ${TARGET_SYMBOL}:`);

    const routeEvaluations = [];
    for (const symbolsPath of candidatePaths) {
        const addressPath = symbolsPath.map((symbol) => deployments.tokens[symbol]);
        let amounts;
        try {
            amounts = await router.getAmountsOut(amountIn, addressPath);
        } catch (error) {
            console.log(`  ⚠️  Route ${formatRoute(symbolsPath)} failed to quote: ${error.reason || error.message}`);
            continue;
        }
        const finalOut = amounts[amounts.length - 1];
        routeEvaluations.push({ symbolsPath, addressPath, amounts, finalOut });
        console.log(`  • ${formatRoute(symbolsPath)} → Expected ${ethers.formatEther(finalOut)} ${TARGET_SYMBOL}`);
    }

    if (routeEvaluations.length === 0) {
        console.error("❌ All candidate routes failed to produce a quote. Aborting swap.");
        process.exit(1);
    }

    routeEvaluations.sort((a, b) => (b.finalOut > a.finalOut ? 1 : b.finalOut < a.finalOut ? -1 : 0));
    const bestRoute = routeEvaluations[0];

    console.log("\n🏆 Best route selected:");
    console.log(`  Path: ${formatRoute(bestRoute.symbolsPath)}`);
    console.log(`  Expected output: ${ethers.formatEther(bestRoute.finalOut)} ${TARGET_SYMBOL}`);

    const intermediateBreakdown = bestRoute.amounts.map((amt, idx) => ({
        symbol: bestRoute.symbolsPath[idx],
        amount: ethers.formatEther(amt)
    }));

    console.log("  Amounts along the route:");
    intermediateBreakdown.forEach((step, idx) => {
        const label = idx === intermediateBreakdown.length - 1 ? "Final" : `After hop ${idx}`;
        console.log(`    ${label}: ${step.amount} ${step.symbol}`);
    });

    const minAmountOut = (bestRoute.finalOut * (100n - SLIPPAGE_PERCENT)) / 100n;
    console.log(`  Minimum acceptable output (slippage ${SLIPPAGE_PERCENT}%): ${ethers.formatEther(minAmountOut)} ${TARGET_SYMBOL}`);

    console.log("\n📊 Pool snapshots before swap:");
    const edgeInfo = [];
    for (let i = 0; i < bestRoute.symbolsPath.length - 1; i++) {
        const fromSymbol = bestRoute.symbolsPath[i];
        const toSymbol = bestRoute.symbolsPath[i + 1];
        const poolEntry = findPoolEntry(deployments.pools, fromSymbol, toSymbol);
        if (!poolEntry) {
            console.error(`❌ Missing pool data for ${fromSymbol}-${toSymbol}.`);
            process.exit(1);
        }
        const snapshot = await getPoolSnapshot(poolEntry.pairAddress, deployments, fromSymbol, toSymbol);
        console.log(`  ${fromSymbol}-${toSymbol}: ${JSON.stringify(snapshot.formatted)}`);
        edgeInfo.push({ fromSymbol, toSymbol, poolEntry, before: snapshot });
    }

    console.log("\n🔑 Approving router for swap...");
    const routerAddress = await router.getAddress();
    await tokenContracts[START_SYMBOL].connect(swapper).approve(routerAddress, amountIn);
    console.log(`✅ Approved ${ethers.formatEther(amountIn)} ${START_SYMBOL} for router`);

    console.log("\n🔄🔄 Executing best-route swap...");
    const deadline = Math.floor(Date.now() / 1000) + 60 * 20;
    const swapTx = await router
        .connect(swapper)
        .swapExactTokensForTokens(amountIn, minAmountOut, bestRoute.addressPath, swapper.address, deadline);

    console.log("⏳ Waiting for transaction confirmation...");
    const receipt = await swapTx.wait();
    console.log("✅ Swap completed! TX:", receipt.hash);
    console.log(`⛽ Gas used: ${receipt.gasUsed.toString()}`);

    const finalStartBalance = await tokenContracts[START_SYMBOL].balanceOf(swapper.address);
    const finalTargetBalance = await tokenContracts[TARGET_SYMBOL].balanceOf(swapper.address);

    const startSpent = startBalanceBefore - finalStartBalance;
    const targetReceived = finalTargetBalance - initialBalances[TARGET_SYMBOL];

    console.log("\n📈 Swap outcome:");
    console.log(`  ${START_SYMBOL} spent: ${ethers.formatEther(startSpent)}`);
    console.log(`  ${TARGET_SYMBOL} received: ${ethers.formatEther(targetReceived)}`);

    console.log("\n📊 Pool snapshots after swap:");
    for (const edge of edgeInfo) {
        const afterSnapshot = await getPoolSnapshot(edge.poolEntry.pairAddress, deployments, edge.fromSymbol, edge.toSymbol);
        console.log(`  ${edge.fromSymbol}-${edge.toSymbol}: ${JSON.stringify(afterSnapshot.formatted)}`);
        edge.after = afterSnapshot;
    }

    console.log("\n� Route summary:");
    console.log(JSON.stringify({
        path: bestRoute.symbolsPath,
        expectedOutput: ethers.formatEther(bestRoute.finalOut),
        minOutput: ethers.formatEther(minAmountOut),
        actual: {
            spent: ethers.formatEther(startSpent),
            received: ethers.formatEther(targetReceived)
        },
        txHash: receipt.hash,
        gasUsed: receipt.gasUsed.toString(),
        timestamp: new Date().toISOString()
    }, null, 2));

    console.log("\n✨ Multi-hop swap with optimal routing completed successfully!");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("❌ Multi-hop swap failed:", error);
        process.exit(1);
    });