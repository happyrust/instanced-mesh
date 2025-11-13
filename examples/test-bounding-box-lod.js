/**
 * 基于包围盒大小的 LOD 自动配置测试
 * 
 * 测试不同大小几何体的 LOD 配置是否合理
 */

import { SmartLODConfigurator, LOD_TEMPLATES } from './LODConfigTemplate.js';

// 测试用的几何体数据
const testGeometries = {
    // 小物体：螺丝
    screw: {
        geo_hash: 'screw_001',
        nouns: ['BOLT'],
        vertex_count: 48,
        triangle_count: 32,
        bounding_box: {
            min: [0, 0, 0],
            max: [5, 5, 20] // 5x5x20mm
        },
        bounding_sphere: {
            center: [2.5, 2.5, 10],
            radius: 12.5
        },
        lods: []
    },
    
    // 中等物体：阀门
    valve: {
        geo_hash: 'valve_001', 
        nouns: ['VALV'],
        vertex_count: 1250,
        triangle_count: 840,
        bounding_box: {
            min: [0, 0, 0],
            max: [200, 150, 300] // 200x150x300mm
        },
        bounding_sphere: {
            center: [100, 75, 150],
            radius: 180
        },
        lods: []
    },
    
    // 大物体：设备
    equipment: {
        geo_hash: 'equipment_001',
        nouns: ['EQUIP'], 
        vertex_count: 8500,
        triangle_count: 5660,
        bounding_box: {
            min: [0, 0, 0],
            max: [2000, 1500, 3000] // 2x1.5x3m
        },
        bounding_sphere: {
            center: [1000, 750, 1500],
            radius: 1950
        },
        lods: []
    },
    
    // 巨大物体：建筑结构
    building: {
        geo_hash: 'building_001',
        nouns: ['STRUCT'],
        vertex_count: 150000,
        triangle_count: 100000,
        bounding_box: {
            min: [0, 0, 0],
            max: [20000, 15000, 30000] // 20x15x30m
        },
        bounding_sphere: {
            center: [10000, 7500, 15000],
            radius: 19500
        },
        lods: []
    }
};

/**
 * 测试 LOD 配置
 */
function testLODConfiguration() {
    console.log('🧪 测试基于包围盒大小的 LOD 自动配置\n');
    
    const configurator = new SmartLODConfigurator('balanced');
    
    Object.entries(testGeometries).forEach(([name, geometry]) => {
        console.log(`📦 测试几何体: ${name.toUpperCase()}`);
        
        // 获取包围盒信息
        const boundingBoxInfo = configurator.getGeometryBoundingBoxInfo(geometry, 1.0);
        console.log(`   特征尺寸: ${boundingBoxInfo.characteristicSize.toFixed(2)}mm`);
        console.log(`   体积: ${(boundingBoxInfo.volume / 1000).toFixed(2)}cm³`);
        console.log(`   表面积: ${(boundingBoxInfo.surfaceArea / 100).toFixed(2)}cm²`);
        
        // 获取自适应配置
        const adaptiveConfig = configurator.computeAdaptiveConfig(boundingBoxInfo);
        console.log(`   几何体类别: ${adaptiveConfig.geometryCategory}`);
        console.log(`   几何体缩放因子: ${adaptiveConfig.geometryScale.toFixed(2)}`);
        console.log(`   尺寸缩放因子: ${adaptiveConfig.sizeScale.toFixed(2)}`);
        console.log(`   距离因子: ${adaptiveConfig.distanceFactor.toFixed(2)}`);
        console.log(`   滞后值: ${adaptiveConfig.hysteresis.toFixed(3)}`);
        
        // 计算 LOD 距离
        const distances = configurator.computeLODDistances(geometry, 1.0);
        const hysteresisArray = configurator.getHysteresisArray(geometry);
        
        console.log(`   LOD 切换距离: ${distances.map((d, i) => `L${i}: ${d.toFixed(1)}mm`).join(' → ')}`);
        console.log(`   LOD 滞后值: ${hysteresisArray.map((h, i) => `L${i}: ${h.toFixed(3)}`).join(', ')}`);
        console.log('');
    });
}

/**
 * 测试不同模板的配置差异
 */
function testTemplateComparison() {
    console.log('🔍 测试不同 LOD 模板的配置差异\n');
    
    const testGeometry = testGeometries.valve; // 使用阀门作为测试对象
    const templates = ['high_quality', 'balanced', 'performance', 'large_scene', 'detailed_view'];
    
    templates.forEach(templateName => {
        console.log(`📊 模板: ${templateName.toUpperCase()}`);
        
        const configurator = new SmartLODConfigurator(templateName);
        const boundingBoxInfo = configurator.getGeometryBoundingBoxInfo(testGeometry, 1.0);
        const adaptiveConfig = configurator.computeAdaptiveConfig(boundingBoxInfo);
        const distances = configurator.computeLODDistances(testGeometry, 1.0);
        const config = configurator.getConfig();
        
        console.log(`   级别数: ${config.levels}`);
        console.log(`   性能模式: ${config.performanceMode}`);
        console.log(`   最小距离: ${config.minDistance}mm`);
        console.log(`   最大距离: ${config.maxDistance}mm`);
        console.log(`   切换距离: ${distances.map((d, i) => `L${i}: ${d.toFixed(1)}mm`).join(' → ')}`);
        console.log('');
    });
}

/**
 * 测试单位转换的影响
 */
function testUnitConversion() {
    console.log('📏 测试单位转换对 LOD 配置的影响\n');
    
    const testGeometry = testGeometries.valve;
    const unitConversions = [
        { factor: 1.0, name: 'mm (毫米)' },
        { factor: 0.001, name: 'm (米)' },
        { factor: 0.000001, name: 'km (千米)' }
    ];
    
    unitConversions.forEach(({ factor, name }) => {
        console.log(`📐 单位: ${name}`);
        
        const configurator = new SmartLODConfigurator('balanced');
        const boundingBoxInfo = configurator.getGeometryBoundingBoxInfo(testGeometry, factor);
        const distances = configurator.computeLODDistances(testGeometry, factor);
        
        console.log(`   特征尺寸: ${boundingBoxInfo.characteristicSize.toFixed(2)}`);
        console.log(`   切换距离: ${distances.map((d, i) => `L${i}: ${d.toFixed(2)}`).join(' → ')}`);
        console.log('');
    });
}

/**
 * 性能基准测试
 */
function performanceBenchmark() {
    console.log('⚡ 性能基准测试\n');
    
    const iterations = 10000;
    const testGeometry = testGeometries.valve;
    const configurator = new SmartLODConfigurator('balanced');
    
    console.log(`🏃 执行 ${iterations} 次 LOD 配置计算...`);
    
    const startTime = performance.now();
    
    for (let i = 0; i < iterations; i++) {
        configurator.computeLODDistances(testGeometry, 1.0);
        configurator.getHysteresisArray(testGeometry);
    }
    
    const endTime = performance.now();
    const totalTime = endTime - startTime;
    const avgTime = totalTime / iterations;
    
    console.log(`   总耗时: ${totalTime.toFixed(2)}ms`);
    console.log(`   平均耗时: ${avgTime.toFixed(4)}ms`);
    console.log(`   每秒可处理: ${(1000 / avgTime).toFixed(0)} 个几何体`);
    console.log('');
}

// 运行所有测试
export function runAllTests() {
    console.log('🚀 开始 LOD 自动配置测试套件\n');
    console.log('=' .repeat(60));
    
    testLODConfiguration();
    console.log('=' .repeat(60));
    
    testTemplateComparison();
    console.log('=' .repeat(60));
    
    testUnitConversion();
    console.log('=' .repeat(60));
    
    performanceBenchmark();
    console.log('=' .repeat(60));
    
    console.log('✅ 所有测试完成！');
}

// 如果直接运行此文件，执行测试
if (typeof window !== 'undefined') {
    // 浏览器环境
    window.testBoundingBoxLOD = { runAllTests };
} else {
    // Node.js 环境
    runAllTests();
}
