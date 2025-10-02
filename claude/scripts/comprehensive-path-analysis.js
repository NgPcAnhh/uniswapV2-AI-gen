const { ethers } = require("hardhat");
const fs = require("fs");

function buildGraph(pools) {
    const graph = {};
    console.log("🕸️ Building connectivity graph from pools:");
    
    for (const [poolKey, poolData] of Object.entries(pools)) {
        const symbols = poolData?.tokenSymbols ?? poolKey.split("-");
        if (!symbols || symbols.length !== 2) continue;
        
        const [a, b] = symbols;
        if (!graph[a]) graph[a] = new Set();
        if (!graph[b]) graph[b] = new Set();
        
        graph[a].add(b);
        graph[b].add(a);
        
        console.log(`  ${a} ↔ ${b} (pool: ${poolKey})`);
    }
    
    console.log("\n📊 Graph connectivity:");
    for (const [token, connections] of Object.entries(graph)) {
        console.log(`  ${token}: connected to [${Array.from(connections).join(', ')}]`);
    }
    
    return graph;
}

function findAllPaths(graph, start, target, maxDepth = 5) {
    const results = [];
    const visited = new Set([start]);

    function dfs(current, path) {
        if (path.length > maxDepth) return;
        
        if (current === target && path.length > 1) {
            results.push([...path]);
            return;
        }
        
        const neighbors = graph[current] || new Set();
        for (const neighbor of neighbors) {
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

function analyzePathComplexity(paths) {
    const complexity = {
        "2-hop": [],
        "3-hop": [],
        "4-hop": [],
        "5-hop": []
    };
    
    for (const path of paths) {
        const hops = path.length - 1;
        const key = `${hops}-hop`;
        if (complexity[key]) {
            complexity[key].push(path);
        }
    }
    
    return complexity;
}

async function comprehensivePathAnalysis() {
    console.log("🔍 COMPREHENSIVE PATH DISCOVERY ANALYSIS\n");

    if (!fs.existsSync("deployments.json")) {
        console.error("❌ deployments.json not found!");
        process.exit(1);
    }

    const deployments = JSON.parse(fs.readFileSync("deployments.json", "utf8"));
    const router = await ethers.getContractAt("UniswapV2Router02", deployments.contracts.UniswapV2Router02);

    // Build graph from actual pools
    const graph = buildGraph(deployments.pools || {});
    
    const START_TOKEN = "TKA";
    const TARGET_TOKEN = "TKE";
    
    console.log(`\n🎯 Finding ALL possible paths: ${START_TOKEN} → ${TARGET_TOKEN}\n`);
    
    // Find all possible paths
    const allPaths = findAllPaths(graph, START_TOKEN, TARGET_TOKEN, 4);
    
    console.log(`📈 DISCOVERY RESULTS:`);
    console.log(`Total paths found: ${allPaths.length}`);
    
    if (allPaths.length === 0) {
        console.log("❌ No paths found! Check pool connectivity.");
        return;
    }
    
    // Analyze by complexity
    const complexity = analyzePathComplexity(allPaths);
    
    console.log("\n📊 PATHS BY COMPLEXITY:");
    for (const [type, paths] of Object.entries(complexity)) {
        if (paths.length > 0) {
            console.log(`\n${type.toUpperCase()} PATHS (${paths.length}):`);
            paths.forEach((path, i) => {
                console.log(`  ${i + 1}. ${path.join(' → ')}`);
            });
        }
    }
    
    console.log("\n💰 EVALUATING ALL PATHS WITH ROUTER:");
    const amountIn = ethers.parseEther("2000");
    const evaluations = [];
    
    for (const symbolsPath of allPaths) {
        const addressPath = symbolsPath.map(symbol => deployments.tokens[symbol]);
        
        try {
            const amounts = await router.getAmountsOut(amountIn, addressPath);
            const finalOut = amounts[amounts.length - 1];
            const hops = symbolsPath.length - 1;
            
            evaluations.push({
                path: symbolsPath,
                hops,
                output: finalOut,
                outputFormatted: ethers.formatEther(finalOut),
                efficiency: Number(ethers.formatEther(finalOut)) / hops // Output per hop
            });
            
        } catch (error) {
            console.log(`  ❌ ${symbolsPath.join(' → ')}: ${error.reason || error.message}`);
        }
    }
    
    // Sort by output (best first)
    evaluations.sort((a, b) => b.output > a.output ? 1 : b.output < a.output ? -1 : 0);
    
    console.log("\n🏆 RANKING ALL PATHS (By Output):");
    evaluations.forEach((evaluation, i) => {
        const rank = i + 1;
        const emoji = rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : "📊";
        
        console.log(`${emoji} #${rank}: ${evaluation.path.join(' → ')}`);
        console.log(`    Output: ${evaluation.outputFormatted} TKE`);
        console.log(`    Hops: ${evaluation.hops}`);
        console.log(`    Efficiency: ${evaluation.efficiency.toFixed(2)} TKE/hop`);
        console.log();
    });
    
    console.log("📈 EFFICIENCY ANALYSIS:");
    console.log("(Efficiency = Output ÷ Number of Hops)\n");
    
    const efficiencyRanking = [...evaluations].sort((a, b) => b.efficiency - a.efficiency);
    
    efficiencyRanking.forEach((evaluation, i) => {
        const rank = i + 1;
        console.log(`${rank}. ${evaluation.path.join(' → ')}: ${evaluation.efficiency.toFixed(2)} TKE/hop`);
    });
    
    // Compare with hardcoded routes
    console.log("\n🔄 COMPARISON WITH CURRENT HARDCODED ROUTES:");
    const hardcodedRoutes = [
        ["TKA", "TKB", "TKE"],
        ["TKA", "TKC", "TKD", "TKE"], 
        ["TKA", "TKB", "TKD", "TKE"]
    ];
    
    console.log("Current script tests these routes:");
    hardcodedRoutes.forEach((route, i) => {
        const found = evaluations.find(evaluation => 
            evaluation.path.length === route.length && 
            evaluation.path.every((token, j) => token === route[j])
        );
        
        if (found) {
            const rank = evaluations.indexOf(found) + 1;
            console.log(`  ${i + 1}. ${route.join(' → ')}: Rank #${rank} (${found.outputFormatted} TKE)`);
        } else {
            console.log(`  ${i + 1}. ${route.join(' → ')}: NOT FOUND in results`);
        }
    });
    
    console.log("\n💡 RECOMMENDATIONS:");
    if (evaluations.length > hardcodedRoutes.length) {
        console.log(`✅ Found ${evaluations.length} total paths vs ${hardcodedRoutes.length} hardcoded`);
        console.log("✅ Dynamic discovery is more comprehensive!");
    }
    
    const bestEfficiency = efficiencyRanking[0];
    const bestOutput = evaluations[0];
    
    if (bestEfficiency.path.join(',') !== bestOutput.path.join(',')) {
        console.log("⚖️  Trade-off detected:");
        console.log(`   Best Output: ${bestOutput.path.join(' → ')} (${bestOutput.outputFormatted} TKE)`);
        console.log(`   Best Efficiency: ${bestEfficiency.path.join(' → ')} (${bestEfficiency.efficiency.toFixed(2)} TKE/hop)`);
    } else {
        console.log(`🎯 Optimal path: ${bestOutput.path.join(' → ')}`);
        console.log("   (Both highest output AND efficiency!)")
    }
    
    return evaluations;
}

comprehensivePathAnalysis()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("❌ Analysis failed:", error);
        process.exit(1);
    });