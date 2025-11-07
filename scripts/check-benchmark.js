#!/usr/bin/env node

/**
 * 基准测试环境检查工具
 * 
 * 用法: node scripts/check-benchmark.js
 */

const fs = require('fs');
const path = require('path');
const http = require('http');

const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function checkFile(filepath, description) {
  const exists = fs.existsSync(filepath);
  if (exists) {
    const stats = fs.statSync(filepath);
    const size = (stats.size / 1024).toFixed(2);
    log(`✅ ${description}: ${filepath} (${size} KB)`, 'green');
    return true;
  } else {
    log(`❌ ${description}: ${filepath} 不存在`, 'red');
    return false;
  }
}

function checkPort(port) {
  return new Promise((resolve) => {
    const server = http.createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => {
      server.close();
      resolve(true);
    });
    server.listen(port);
  });
}

async function main() {
  log('\n🔍 基准测试环境检查\n', 'cyan');
  
  const projectRoot = path.resolve(__dirname, '..');
  log(`📁 项目根目录: ${projectRoot}\n`, 'blue');
  
  // 检查必要文件
  log('📄 检查文件...', 'blue');
  const files = [
    {
      path: path.join(projectRoot, 'examples/compression-benchmark.html'),
      desc: '测试页面'
    },
    {
      path: path.join(projectRoot, 'public/bundles/21491_18946_mm/instances.json'),
      desc: '测试数据'
    },
    {
      path: path.join(projectRoot, 'public/bundles/21491_18946_mm/geometry_manifest.json'),
      desc: '几何清单'
    }
  ];
  
  let allFilesExist = true;
  files.forEach(({ path: filepath, desc }) => {
    if (!checkFile(filepath, desc)) {
      allFilesExist = false;
    }
  });
  
  if (!allFilesExist) {
    log('\n⚠️  部分文件缺失，请检查文件路径', 'yellow');
  }
  
  // 检查端口
  log('\n🌐 检查端口...', 'blue');
  const ports = [5173, 8080, 3000];
  for (const port of ports) {
    const available = await checkPort(port);
    if (available) {
      log(`✅ 端口 ${port} 可用`, 'green');
    } else {
      log(`⚠️  端口 ${port} 已占用 (可能有服务正在运行)`, 'yellow');
    }
  }
  
  // 生成访问 URL
  log('\n🚀 建议的访问方式:\n', 'cyan');
  
  log('方法 1: Vite Dev Server (推荐)', 'green');
  log('  启动: npm run dev');
  log('  访问: http://localhost:5173/examples/compression-benchmark.html');
  log('  数据路径: /bundles/21491_18946_mm/instances.json\n');
  
  log('方法 2: Python HTTP Server', 'green');
  log('  启动: python3 -m http.server 8080');
  log('  访问: http://localhost:8080/examples/compression-benchmark.html');
  log('  数据路径: /public/bundles/21491_18946_mm/instances.json\n');
  
  log('方法 3: Node.js http-server', 'green');
  log('  启动: npx http-server -p 8080 --cors');
  log('  访问: http://localhost:8080/examples/compression-benchmark.html');
  log('  数据路径: /public/bundles/21491_18946_mm/instances.json\n');
  
  // 浏览器检查
  log('💻 浏览器要求:', 'blue');
  log('  Chrome/Edge: 80+');
  log('  Firefox: 113+');
  log('  Safari: 16.4+');
  log('  (需要支持 CompressionStream API)\n');
  
  // 常见问题
  log('🔧 如果遇到问题:', 'yellow');
  log('  1. CORS 错误 → 使用普通 <script> 标签 (已修复)');
  log('  2. 404 错误 → 检查数据路径是否正确');
  log('  3. runBenchmark not defined → 清除缓存并刷新页面');
  log('  4. CompressionStream 错误 → 更新浏览器版本\n');
  
  // 快速测试
  log('🧪 快速测试 (在浏览器控制台运行):', 'blue');
  log(`
fetch('/bundles/21491_18946_mm/instances.json')
  .then(r => {
    if (r.ok) {
      console.log('✅ Vite 路径正确');
      return r.json();
    } else {
      return fetch('/public/bundles/21491_18946_mm/instances.json')
        .then(r2 => {
          if (r2.ok) {
            console.log('✅ Python/http-server 路径正确');
            return r2.json();
          } else {
            console.error('❌ 两种路径都失败');
          }
        });
    }
  })
  .then(data => console.log('数据大小:', JSON.stringify(data).length, 'bytes'));
  `.trim());
  
  log('\n✅ 检查完成!\n', 'green');
}

main().catch(err => {
  log(`\n❌ 检查失败: ${err.message}\n`, 'red');
  process.exit(1);
});








