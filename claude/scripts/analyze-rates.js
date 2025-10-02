const { ethers } = require("hardhat");
const fs = require("fs");

async function analyzePoolRates() {
    console.log("📊 PHÂN TÍCH TỶ GIÁ VÀ ROUTES\n");

    if (!fs.existsSync("deployments.json")) {
        console.error("❌ deployments.json not found!");
        process.exit(1);
    }

    const deployments = JSON.parse(fs.readFileSync("deployments.json", "utf8"));
    const router = await ethers.getContractAt("UniswapV2Router02", deployments.contracts.UniswapV2Router02);

    // Pool configurations từ script
    const poolsConfig = [
        { symbolA: "TKA", symbolB: "TKB", amountA: "50000", amountB: "25000" },
        { symbolA: "TKA", symbolB: "TKC", amountA: "40000", amountB: "65000" },
        { symbolA: "TKB", symbolB: "TKD", amountA: "35000", amountB: "20000" },
        { symbolA: "TKC", symbolB: "TKD", amountA: "45000", amountB: "15000" },
        { symbolA: "TKD", symbolB: "TKE", amountA: "28000", amountB: "50000" },
        { symbolA: "TKB", symbolB: "TKE", amountA: "22000", amountB: "42000" }
    ];

    console.log("🏊 POOL RESERVES VÀ TỶ GIÁ:");
    const rates = {};

    for (const pool of poolsConfig) {
        const amountA = parseFloat(pool.amountA);
        const amountB = parseFloat(pool.amountB);
        
        // Tỷ giá A -> B
        const rateAB = amountB / amountA;
        // Tỷ giá B -> A  
        const rateBA = amountA / amountB;
        
        rates[`${pool.symbolA}->${pool.symbolB}`] = rateAB;
        rates[`${pool.symbolB}->${pool.symbolA}`] = rateBA;
        
        console.log(`  ${pool.symbolA}-${pool.symbolB}:`);
        console.log(`    Reserves: ${amountA.toLocaleString()} ${pool.symbolA} / ${amountB.toLocaleString()} ${pool.symbolB}`);
        console.log(`    Rate: 1 ${pool.symbolA} = ${rateAB.toFixed(4)} ${pool.symbolB}`);
        console.log(`    Rate: 1 ${pool.symbolB} = ${rateBA.toFixed(4)} ${pool.symbolA}`);
        console.log();
    }

    console.log("🧮 TÍNH TOÁN CHI TIẾT CÁC ROUTES (2000 TKA):\n");

    // Route 1: TKA -> TKB -> TKE (2 hops)
    console.log("🔥 ROUTE 1: TKA → TKB → TKE");
    
    const hop1_rate = rates["TKA->TKB"]; // 0.5
    const hop2_rate = rates["TKB->TKE"]; // 42000/22000 = 1.909
    
    console.log(`  Hop 1: TKA → TKB`);
    console.log(`    Rate: 1 TKA = ${hop1_rate.toFixed(4)} TKB`);
    console.log(`    2000 TKA = ${(2000 * hop1_rate).toFixed(2)} TKB`);
    
    console.log(`  Hop 2: TKB → TKE`);
    console.log(`    Rate: 1 TKB = ${hop2_rate.toFixed(4)} TKE`);
    console.log(`    ${(2000 * hop1_rate).toFixed(2)} TKB = ${(2000 * hop1_rate * hop2_rate).toFixed(2)} TKE`);
    
    const route1_theoretical = 2000 * hop1_rate * hop2_rate;
    console.log(`  📈 Theoretical output: ${route1_theoretical.toFixed(2)} TKE`);
    console.log();

    // Route 2: TKA -> TKC -> TKD -> TKE (3 hops)
    console.log("🔶 ROUTE 2: TKA → TKC → TKD → TKE");
    
    const hop2_1_rate = rates["TKA->TKC"]; // 65000/40000 = 1.625
    const hop2_2_rate = rates["TKC->TKD"]; // 15000/45000 = 0.333
    const hop2_3_rate = rates["TKD->TKE"]; // 50000/28000 = 1.786
    
    console.log(`  Hop 1: TKA → TKC`);
    console.log(`    Rate: 1 TKA = ${hop2_1_rate.toFixed(4)} TKC`);
    console.log(`    2000 TKA = ${(2000 * hop2_1_rate).toFixed(2)} TKC`);
    
    console.log(`  Hop 2: TKC → TKD`);
    console.log(`    Rate: 1 TKC = ${hop2_2_rate.toFixed(4)} TKD`);
    console.log(`    ${(2000 * hop2_1_rate).toFixed(2)} TKC = ${(2000 * hop2_1_rate * hop2_2_rate).toFixed(2)} TKD`);
    
    console.log(`  Hop 3: TKD → TKE`);
    console.log(`    Rate: 1 TKD = ${hop2_3_rate.toFixed(4)} TKE`);
    console.log(`    ${(2000 * hop2_1_rate * hop2_2_rate).toFixed(2)} TKD = ${(2000 * hop2_1_rate * hop2_2_rate * hop2_3_rate).toFixed(2)} TKE`);
    
    const route2_theoretical = 2000 * hop2_1_rate * hop2_2_rate * hop2_3_rate;
    console.log(`  📈 Theoretical output: ${route2_theoretical.toFixed(2)} TKE`);
    console.log();

    // Route 3: TKA -> TKB -> TKD -> TKE (3 hops)
    console.log("🔸 ROUTE 3: TKA → TKB → TKD → TKE");
    
    const hop3_1_rate = rates["TKA->TKB"]; // 0.5
    const hop3_2_rate = rates["TKB->TKD"]; // 20000/35000 = 0.571
    const hop3_3_rate = rates["TKD->TKE"]; // 1.786
    
    console.log(`  Hop 1: TKA → TKB`);
    console.log(`    Rate: 1 TKA = ${hop3_1_rate.toFixed(4)} TKB`);
    console.log(`    2000 TKA = ${(2000 * hop3_1_rate).toFixed(2)} TKB`);
    
    console.log(`  Hop 2: TKB → TKD`);
    console.log(`    Rate: 1 TKB = ${hop3_2_rate.toFixed(4)} TKD`);
    console.log(`    ${(2000 * hop3_1_rate).toFixed(2)} TKB = ${(2000 * hop3_1_rate * hop3_2_rate).toFixed(2)} TKD`);
    
    console.log(`  Hop 3: TKD → TKE`);
    console.log(`    Rate: 1 TKD = ${hop3_3_rate.toFixed(4)} TKE`);
    console.log(`    ${(2000 * hop3_1_rate * hop3_2_rate).toFixed(2)} TKD = ${(2000 * hop3_1_rate * hop3_2_rate * hop3_3_rate).toFixed(2)} TKE`);
    
    const route3_theoretical = 2000 * hop3_1_rate * hop3_2_rate * hop3_3_rate;
    console.log(`  📈 Theoretical output: ${route3_theoretical.toFixed(2)} TKE`);
    console.log();

    console.log("📊 SO SÁNH VÀ PHÂN TÍCH:");
    console.log(`Route 1 (2 hops): ${route1_theoretical.toFixed(2)} TKE`);
    console.log(`Route 2 (3 hops): ${route2_theoretical.toFixed(2)} TKE`);
    console.log(`Route 3 (3 hops): ${route3_theoretical.toFixed(2)} TKE`);
    console.log();

    console.log("🎯 NGUYÊN NHÂN CHÊNH LỆCH LỚN:");
    console.log("1. TKB→TKD pool có tỷ giá rất tệ: 1 TKB = 0.571 TKD");
    console.log("   (35000 TKB / 20000 TKD = tỷ lệ không cân bằng)");
    console.log();
    console.log("2. Route 1 chỉ có 2 hops nên ít loss hơn");
    console.log("   TKA→TKB (rate 0.5) → TKE (rate 1.909) = tốt");
    console.log();
    console.log("3. Route 3 bị bottleneck ở TKB→TKD với rate 0.571");
    console.log("   Làm mất 43% giá trị ngay hop 2!");
    console.log();
    console.log("4. AMM fees (0.3% mỗi hop) cũng tích lũy:");
    console.log("   - Route 1: 2 hops = ~0.6% fee");
    console.log("   - Route 2&3: 3 hops = ~0.9% fee");

    console.log("\n💡 KẾT LUẬN:");
    console.log("Chênh lệch lớn là do thiết kế pool reserves không cân bằng,");
    console.log("tạo ra arbitrage opportunities trong thực tế!");

    // Test với Uniswap router để xác nhận
    console.log("\n🧪 XÁC NHẬN VỚI ROUTER:");
    
    const amountIn = ethers.parseEther("2000");
    const routes = [
        [deployments.tokens.TKA, deployments.tokens.TKB, deployments.tokens.TKE],
        [deployments.tokens.TKA, deployments.tokens.TKC, deployments.tokens.TKD, deployments.tokens.TKE],
        [deployments.tokens.TKA, deployments.tokens.TKB, deployments.tokens.TKD, deployments.tokens.TKE]
    ];

    for (let i = 0; i < routes.length; i++) {
        try {
            const amounts = await router.getAmountsOut(amountIn, routes[i]);
            const finalOut = amounts[amounts.length - 1];
            console.log(`Route ${i + 1} actual: ${ethers.formatEther(finalOut)} TKE`);
        } catch (error) {
            console.log(`Route ${i + 1} failed: ${error.message}`);
        }
    }
}

analyzePoolRates()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("❌ Analysis failed:", error);
        process.exit(1);
    });