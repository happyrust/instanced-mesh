/**
 * 压缩方案性能基准测试
 *
 * 对比三种方案:
 * 1. Gzip 压缩 (浏览器原生)
 * 2. 二进制格式 (自定义 TypedArray)
 * 3. MessagePack (第三方库)
 */

import { BinaryInstancesCodec, type InstancesJSON } from './binary-instances-codec.js';

// MessagePack 方案 (需要安装: npm install msgpack-lite)
// import msgpack from 'msgpack-lite';

interface BenchmarkResult {
  method: string;
  originalSize: number;
  compressedSize: number;
  compressionRatio: number;
  encodeTime: number;
  decodeTime: number;
  totalTime: number;
  decodeThroughput: number; // MB/s
}

export class CompressionBenchmark {
  private data: InstancesJSON;
  private jsonString: string;

  constructor(data: InstancesJSON) {
    this.data = data;
    this.jsonString = JSON.stringify(data);
  }

  /**
   * 方案 1: Gzip (浏览器原生 CompressionStream)
   */
  async benchmarkGzip(): Promise<BenchmarkResult> {
    const originalSize = this.jsonString.length;

    // 编码
    const encodeStart = performance.now();
    const blob = new Blob([this.jsonString]);
    const stream = blob.stream();
    const compressed = stream.pipeThrough(new CompressionStream('gzip'));
    const compressedBlob = await new Response(compressed).blob();
    const compressedSize = compressedBlob.size;
    const encodeTime = performance.now() - encodeStart;

    // 解码
    const decodeStart = performance.now();
    const decompressedStream = compressedBlob.stream().pipeThrough(new DecompressionStream('gzip'));
    const decompressedText = await new Response(decompressedStream).text();
    const decoded = JSON.parse(decompressedText);
    const decodeTime = performance.now() - decodeStart;

    return {
      method: 'Gzip (浏览器原生)',
      originalSize,
      compressedSize,
      compressionRatio: compressedSize / originalSize,
      encodeTime,
      decodeTime,
      totalTime: encodeTime + decodeTime,
      decodeThroughput: (originalSize / 1024 / 1024) / (decodeTime / 1000)
    };
  }

  /**
   * 方案 2: 二进制格式 + Gzip
   */
  async benchmarkBinary(): Promise<BenchmarkResult> {
    const originalSize = this.jsonString.length;

    // 编码
    const encodeStart = performance.now();
    const binaryBuffer = BinaryInstancesCodec.encode(this.data);
    const binaryBlob = new Blob([binaryBuffer]);
    const stream = binaryBlob.stream();
    const compressed = stream.pipeThrough(new CompressionStream('gzip'));
    const compressedBlob = await new Response(compressed).blob();
    const compressedSize = compressedBlob.size;
    const encodeTime = performance.now() - encodeStart;

    // 解码
    const decodeStart = performance.now();
    const decompressedStream = compressedBlob.stream().pipeThrough(new DecompressionStream('gzip'));
    const decompressedBuffer = await new Response(decompressedStream).arrayBuffer();
    const decoded = BinaryInstancesCodec.decode(decompressedBuffer);
    const decodeTime = performance.now() - decodeStart;

    return {
      method: '二进制格式 + Gzip',
      originalSize,
      compressedSize,
      compressionRatio: compressedSize / originalSize,
      encodeTime,
      decodeTime,
      totalTime: encodeTime + decodeTime,
      decodeThroughput: (originalSize / 1024 / 1024) / (decodeTime / 1000)
    };
  }

  /**
   * 方案 3: 纯二进制格式 (不压缩)
   */
  async benchmarkBinaryOnly(): Promise<BenchmarkResult> {
    const originalSize = this.jsonString.length;

    // 编码
    const encodeStart = performance.now();
    const binaryBuffer = BinaryInstancesCodec.encode(this.data);
    const compressedSize = binaryBuffer.byteLength;
    const encodeTime = performance.now() - encodeStart;

    // 解码
    const decodeStart = performance.now();
    const decoded = BinaryInstancesCodec.decode(binaryBuffer);
    const decodeTime = performance.now() - decodeStart;

    return {
      method: '二进制格式 (无压缩)',
      originalSize,
      compressedSize,
      compressionRatio: compressedSize / originalSize,
      encodeTime,
      decodeTime,
      totalTime: encodeTime + decodeTime,
      decodeThroughput: (originalSize / 1024 / 1024) / (decodeTime / 1000)
    };
  }

  /**
   * 方案 4: 纯 JSON (基准)
   */
  async benchmarkPlainJSON(): Promise<BenchmarkResult> {
    const originalSize = this.jsonString.length;

    // 编码
    const encodeStart = performance.now();
    const jsonStr = JSON.stringify(this.data);
    const encodeTime = performance.now() - encodeStart;

    // 解码
    const decodeStart = performance.now();
    const decoded = JSON.parse(jsonStr);
    const decodeTime = performance.now() - decodeStart;

    return {
      method: 'JSON (无压缩)',
      originalSize,
      compressedSize: originalSize,
      compressionRatio: 1.0,
      encodeTime,
      decodeTime,
      totalTime: encodeTime + decodeTime,
      decodeThroughput: (originalSize / 1024 / 1024) / (decodeTime / 1000)
    };
  }

  /**
   * 运行完整基准测试
   */
  async runAll(iterations: number = 5): Promise<void> {
    console.log('🚀 压缩方案性能基准测试');
    console.log(`📦 测试数据大小: ${(this.jsonString.length / 1024).toFixed(2)} KB`);
    console.log(`🔄 迭代次数: ${iterations}\n`);

    const methods = [
      { name: 'JSON (无压缩)', fn: () => this.benchmarkPlainJSON() },
      { name: '二进制格式 (无压缩)', fn: () => this.benchmarkBinaryOnly() },
      { name: 'Gzip', fn: () => this.benchmarkGzip() },
      { name: '二进制 + Gzip', fn: () => this.benchmarkBinary() }
    ];

    const allResults: BenchmarkResult[][] = [];

    for (const method of methods) {
      console.log(`⏳ 测试 ${method.name}...`);
      const results: BenchmarkResult[] = [];

      for (let i = 0; i < iterations; i++) {
        const result = await method.fn();
        results.push(result);
      }

      allResults.push(results);
    }

    // 计算平均值
    console.log('\n📊 测试结果 (平均值):\n');

    const avgResults = allResults.map((results) => {
      const avg = results.reduce((acc, r) => ({
        method: r.method,
        originalSize: r.originalSize,
        compressedSize: acc.compressedSize + r.compressedSize / results.length,
        compressionRatio: acc.compressionRatio + r.compressionRatio / results.length,
        encodeTime: acc.encodeTime + r.encodeTime / results.length,
        decodeTime: acc.decodeTime + r.decodeTime / results.length,
        totalTime: acc.totalTime + r.totalTime / results.length,
        decodeThroughput: acc.decodeThroughput + r.decodeThroughput / results.length
      }), {
        method: results[0].method,
        originalSize: results[0].originalSize,
        compressedSize: 0,
        compressionRatio: 0,
        encodeTime: 0,
        decodeTime: 0,
        totalTime: 0,
        decodeThroughput: 0
      });

      return avg;
    });

    // 打印表格
    this.printResultsTable(avgResults);

    // 打印结论
    this.printConclusions(avgResults);
  }

  private printResultsTable(results: BenchmarkResult[]): void {
    console.log('┌─────────────────────────┬──────────────┬──────────────┬─────────────┬─────────────┬─────────────┬──────────────┐');
    console.log('│ 方案                    │ 压缩后大小   │ 压缩率       │ 编码时间    │ 解码时间    │ 总时间      │ 解码吞吐量   │');
    console.log('├─────────────────────────┼──────────────┼──────────────┼─────────────┼─────────────┼─────────────┼──────────────┤');

    results.forEach((r) => {
      const method = r.method.padEnd(23);
      const size = `${(r.compressedSize / 1024).toFixed(2)} KB`.padStart(12);
      const ratio = `${(r.compressionRatio * 100).toFixed(1)}%`.padStart(12);
      const encodeTime = `${r.encodeTime.toFixed(2)} ms`.padStart(11);
      const decodeTime = `${r.decodeTime.toFixed(2)} ms`.padStart(11);
      const totalTime = `${r.totalTime.toFixed(2)} ms`.padStart(11);
      const throughput = `${r.decodeThroughput.toFixed(2)} MB/s`.padStart(12);

      console.log(`│ ${method} │ ${size} │ ${ratio} │ ${encodeTime} │ ${decodeTime} │ ${totalTime} │ ${throughput} │`);
    });

    console.log('└─────────────────────────┴──────────────┴──────────────┴─────────────┴─────────────┴─────────────┴──────────────┘');
  }

  private formatResult(result: BenchmarkResult): string {
    return `  ${result.method}:\n`
      + `    压缩后大小: ${(result.compressedSize / 1024).toFixed(2)} KB\n`
      + `    压缩率: ${(result.compressionRatio * 100).toFixed(1)}%\n`
      + `    编码时间: ${result.encodeTime.toFixed(2)} ms\n`
      + `    解码时间: ${result.decodeTime.toFixed(2)} ms\n`
      + `    总时间: ${result.totalTime.toFixed(2)} ms\n`
      + `    解码吞吐量: ${result.decodeThroughput.toFixed(2)} MB/s\n`;
  }

  private printConclusions(results: BenchmarkResult[]): void {
    console.log('\n🎯 性能分析:\n');

    // 找出最快的解码方案
    const fastestDecode = results.reduce((a, b) =>
      a.decodeTime < b.decodeTime ? a : b
    );

    // 找出最小的文件大小
    const smallestSize = results.reduce((a, b) =>
      a.compressedSize < b.compressedSize ? a : b
    );

    // 找出最高的吞吐量
    const highestThroughput = results.reduce((a, b) =>
      a.decodeThroughput > b.decodeThroughput ? a : b
    );

    console.log(`✨ 最快解码速度: ${fastestDecode.method}`);
    console.log(`   解码时间: ${fastestDecode.decodeTime.toFixed(2)} ms`);
    console.log(`   吞吐量: ${fastestDecode.decodeThroughput.toFixed(2)} MB/s\n`);

    console.log(`📦 最小文件大小: ${smallestSize.method}`);
    console.log(`   大小: ${(smallestSize.compressedSize / 1024).toFixed(2)} KB`);
    console.log(`   压缩率: ${(smallestSize.compressionRatio * 100).toFixed(1)}%\n`);

    console.log(`🚀 最高吞吐量: ${highestThroughput.method}`);
    console.log(`   吞吐量: ${highestThroughput.decodeThroughput.toFixed(2)} MB/s\n`);

    console.log('💡 推荐方案:');

    if (fastestDecode.method.includes('二进制格式 (无压缩)')) {
      console.log('   🏆 对于需要极致解码速度的场景 → 二进制格式 (无压缩)');
      console.log('      优势: 解码最快，直接映射到 TypedArray');
      console.log('      劣势: 文件较大，需要更多带宽');
    }

    if (smallestSize.method.includes('Gzip')) {
      console.log('   🏆 对于需要最小文件大小的场景 → Gzip 或 二进制 + Gzip');
      console.log('      优势: 文件最小，节省带宽');
      console.log('      劣势: 解码稍慢');
    }

    console.log('   🏆 综合推荐 → 二进制格式 + Gzip');
    console.log('      优势: 兼顾压缩率和解码速度');
    console.log('      实现: 零依赖，浏览器原生支持');
  }
}

// 使用示例
export async function runBenchmark(jsonUrl: string) {
  try {
    console.log('📥 加载测试数据...');
    const response = await fetch(jsonUrl);
    const data: InstancesJSON = await response.json();

    const benchmark = new CompressionBenchmark(data);
    await benchmark.runAll(5);
  } catch (error) {
    console.error('❌ 基准测试失败:', error);
  }
}

// 在浏览器控制台运行:
// import { runBenchmark } from './benchmark';
// runBenchmark('/bundles/21491_18946_mm/instances.json');
