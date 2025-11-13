/**
 * 通用 LOD 自动配置模板
 *
 * 提供基于距离、场景大小和性能需求的智能 LOD 配置
 */
import { Vector3 } from 'three';

// 预定义的 LOD 配置模板
export const LOD_TEMPLATES = {
  // 高质量模式 - 适用于展示和近距离观察
  high_quality: {
    levels: 4,
    minDistance: 10,
    maxDistance: 500,
    distanceFactor: 1.5,
    geometryScale: 8,
    hysteresis: 0.05,
    enableDynamic: true,
    performanceMode: 'quality'
  },
  // 平衡模式 - 适用于一般应用
  balanced: {
    levels: 3,
    minDistance: 20,
    maxDistance: 1000,
    distanceFactor: 1.8,
    geometryScale: 6,
    hysteresis: 0.1,
    enableDynamic: true,
    performanceMode: 'balanced'
  },
  // 性能优先模式 - 适用于大型场景和远距离观察
  performance: {
    levels: 3,
    minDistance: 50,
    maxDistance: 2000,
    distanceFactor: 2.0,
    geometryScale: 4,
    hysteresis: 0.15,
    enableDynamic: false,
    performanceMode: 'performance'
  },
  // 超大场景模式 - 适用于工厂、城市等大型场景
  large_scene: {
    levels: 5,
    minDistance: 100,
    maxDistance: 5000,
    distanceFactor: 1.6,
    geometryScale: 3,
    hysteresis: 0.1,
    enableDynamic: true,
    performanceMode: 'performance'
  },
  // 精细观察模式 - 适用于产品展示、设计审查
  detailed_view: {
    levels: 4,
    minDistance: 5,
    maxDistance: 200,
    distanceFactor: 1.3,
    geometryScale: 12,
    hysteresis: 0.03,
    enableDynamic: true,
    performanceMode: 'quality'
  }
};

/**
 * 智能 LOD 配置计算器
 */
export class SmartLODConfigurator {
  constructor(config = 'balanced') {
    this.config = typeof config === 'string' ? LOD_TEMPLATES[config] : config;
  }

  /**
   * 计算智能 LOD 切换距离（基于包围盒大小）
   */
  computeLODDistances(geometryEntry, unitConversionFactor = 1.0) {
    const distances = new Array(this.config.levels).fill(0);
    if (this.config.levels === 0) {
      return distances;
    }

    // 获取几何体包围盒信息
    const boundingBoxInfo = this.getGeometryBoundingBoxInfo(geometryEntry, unitConversionFactor);
    const radius = boundingBoxInfo.radius;
    const volume = boundingBoxInfo.volume;
    const surfaceArea = boundingBoxInfo.surfaceArea;

    // 基于包围盒大小的自适应距离计算
    const adaptiveConfig = this.computeAdaptiveConfig(boundingBoxInfo);

    // 计算基础距离 - 结合几何体大小、体积和表面积
    const sizeFactor = Math.pow(volume, 1 / 3); // 体积的立方根作为特征尺寸
    const baseDistance = Math.max(
      radius * adaptiveConfig.geometryScale,
      sizeFactor * adaptiveConfig.sizeScale,
      this.config.minDistance
    );

    // 计算各级别距离，使用自适应的缩放因子
    distances[0] = baseDistance; // ensure first LOD distance is set
for (let i = 1; i < this.config.levels; i++) {
      let distance = baseDistance * Math.pow(adaptiveConfig.distanceFactor, i - 1);

      // 基于表面积的微调 - 表面积大的物体需要更远的切换距离
      const surfaceAdjustment = 1 + (surfaceArea / 10000) * 0.1;
      distance *= surfaceAdjustment;

      // 确保距离在合理范围内
      distance = Math.min(distance, this.config.maxDistance);
      distance = Math.max(distance, this.config.minDistance + (i * 10));

      distances[i] = distance;
    }

    return distances;
  }

  /**
   * 获取滞后值数组（基于几何体特征自适应）
   */
  getHysteresisArray(geometryEntry = null) {
    if (geometryEntry) {
      // 基于几何体包围盒信息计算自适应滞后值
      const boundingBoxInfo = this.getGeometryBoundingBoxInfo(geometryEntry, 1.0);
      const adaptiveConfig = this.computeAdaptiveConfig(boundingBoxInfo);

      // 为每个LOD级别计算略有不同的滞后值
      const hysteresisArray = [];
      for (let i = 0; i < this.config.levels; i++) {
        // 高级别（近距离）使用较小的滞后值，低级别（远距离）使用较大的滞后值
        const levelAdjustment = 1 + (i * 0.2);
        const hysteresis = adaptiveConfig.hysteresis * levelAdjustment;
        hysteresisArray.push(Math.min(hysteresis, 0.3)); // 限制最大滞后值
      }
      return hysteresisArray;
    } else {
      // 回退到默认配置
      return new Array(this.config.levels).fill(this.config.hysteresis);
    }
  }

  /**
   * 获取几何体包围盒详细信息
   */
  getGeometryBoundingBoxInfo(entry, unitConversionFactor = 1.0) {
    let min = [0, 0, 0], max = [0, 0, 0];
    let hasBoundingBox = false;

    if (entry.bounding_box) {
      min = entry.bounding_box.min;
      max = entry.bounding_box.max;
      hasBoundingBox = true;
    } else if (entry.bounding_sphere) {
      // 如果只有包围球，构造一个立方体包围盒
      const r = entry.bounding_sphere.radius;
      const c = entry.bounding_sphere.center;
      min = [c[0] - r, c[1] - r, c[2] - r];
      max = [c[0] + r, c[1] + r, c[2] + r];
      hasBoundingBox = true;
    }

    // 应用单位转换因子
    const scale = unitConversionFactor;
    const scaledMin = min.map((v) => v * scale);
    const scaledMax = max.map((v) => v * scale);

    // 计算包围盒尺寸
    const dx = scaledMax[0] - scaledMin[0];
    const dy = scaledMax[1] - scaledMin[1];
    const dz = scaledMax[2] - scaledMin[2];

    // 计算体积、表面积和半径
    const volume = hasBoundingBox ? dx * dy * dz : Math.pow(100, 3); // 默认体积
    const surfaceArea = hasBoundingBox ? 2 * (dx * dy + dy * dz + dz * dx) : 6 * Math.pow(100, 2); // 默认表面积
    const radius = hasBoundingBox ? Math.sqrt(dx * dx + dy * dy + dz * dz) * 0.5 : 50; // 默认半径

    // 计算特征尺寸（用于距离计算）
    const characteristicSize = Math.pow(volume, 1 / 3);

    return {
      min: scaledMin,
      max: scaledMax,
      size: { x: dx, y: dy, z: dz },
      volume,
      surfaceArea,
      radius,
      characteristicSize,
      hasBoundingBox
    };
  }

  /**
   * 基于包围盒信息计算自适应配置
   */
  computeAdaptiveConfig(boundingBoxInfo) {
    const { volume, surfaceArea, radius, characteristicSize } = boundingBoxInfo;

    // 根据几何体大小分类
    let geometryCategory;
    if (characteristicSize < 10) {
      geometryCategory = 'small'; // 小物体：螺丝、垫片等
    } else if (characteristicSize < 100) {
      geometryCategory = 'medium'; // 中等物体：阀门、法兰等
    } else if (characteristicSize < 1000) {
      geometryCategory = 'large'; // 大物体：设备、管道段等
    } else {
      geometryCategory = 'huge'; // 巨大物体：建筑结构、大型设备等
    }

    // 根据几何体类别调整配置参数
    const adaptiveConfigs = {
      small: {
        geometryScale: 12, // 小物体需要更近的切换距离
        sizeScale: 8,
        distanceFactor: 1.3, // 较小的距离递增
        hysteresis: 0.03 // 较小的滞后值，更敏感的切换
      },
      medium: {
        geometryScale: 8,
        sizeScale: 6,
        distanceFactor: 1.6,
        hysteresis: 0.08
      },
      large: {
        geometryScale: 4,
        sizeScale: 3,
        distanceFactor: 2.0,
        hysteresis: 0.12
      },
      huge: {
        geometryScale: 2,
        sizeScale: 1.5,
        distanceFactor: 2.5,
        hysteresis: 0.15
      }
    };

    const baseConfig = adaptiveConfigs[geometryCategory];

    // 基于体积密度进行微调
    const density = volume / (surfaceArea + 1); // 体积与表面积的比值
    const densityAdjustment = Math.max(0.8, Math.min(1.2, 1 + (density - 100) / 1000));

    return {
      ...baseConfig,
      geometryScale: baseConfig.geometryScale * densityAdjustment,
      sizeScale: baseConfig.sizeScale * densityAdjustment,
      geometryCategory
    };
  }

  /**
   * 获取当前配置
   */
  getConfig() {
    return { ...this.config };
  }
}