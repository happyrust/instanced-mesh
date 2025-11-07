/**
 * 二进制 Instances 编解码器
 * 
 * 格式设计:
 * - 使用 TypedArray 存储数值数据
 * - 字符串池化减少重复
 * - 可选 gzip 二次压缩
 * 
 * 预期压缩率: 60-70% (不含 gzip)
 * 结合 gzip: 85-90%
 */

export interface InstancesJSON {
  version: number;
  generated_at: string;
  colors: number[][];
  components: ComponentJSON[];
  tubings: TubingJSON[];
}

export interface ComponentJSON {
  refno: string;
  noun: string;
  name: string | null;
  instances: InstanceJSON[];
}

export interface TubingJSON {
  refno: string;
  name: string;
  instances: InstanceJSON[];
}

export interface InstanceJSON {
  geo_hash: string;
  matrix: number[];
  geo_index: number;
  color_index: number;
  uniforms?: Record<string, any>;
}

// 二进制格式常量
const MAGIC = 0x41494E53; // 'AINS' (Aios INStances)
const VERSION = 1;

export class BinaryInstancesCodec {
  /**
   * 编码为二进制格式
   */
  static encode(data: InstancesJSON): ArrayBuffer {
    const encoder = new TextEncoder();
    
    // 1. 构建字符串表
    const stringSet = new Set<string>();
    stringSet.add(data.generated_at);
    
    data.components.forEach(comp => {
      stringSet.add(comp.refno);
      stringSet.add(comp.noun);
      if (comp.name) stringSet.add(comp.name);
      comp.instances.forEach(inst => {
        stringSet.add(inst.geo_hash);
      });
    });
    
    data.tubings.forEach(tub => {
      stringSet.add(tub.refno);
      stringSet.add(tub.name);
      tub.instances.forEach(inst => {
        stringSet.add(inst.geo_hash);
      });
    });
    
    const strings = Array.from(stringSet);
    const stringToIndex = new Map(strings.map((s, i) => [s, i]));
    
    // 2. 计算总大小
    const stringTableBytes = encoder.encode(strings.join('\0'));
    const headerSize = 32; // magic(4) + version(4) + flags(4) + counts(4*4) + offsets(2*4)
    const colorSize = data.colors.length * 4 * 4; // RGBA float32
    const stringTableSize = 4 + stringTableBytes.byteLength;
    
    let instancesSize = 0;
    const countInstances = (instances: InstanceJSON[]) => {
      // geoHashIndex(4) + matrix(64) + geoIndex(2) + colorIndex(1) + padding(1) = 72 bytes
      instancesSize += instances.length * 72;
    };
    data.components.forEach(c => countInstances(c.instances));
    data.tubings.forEach(t => countInstances(t.instances));
    
    const componentsHeaderSize = data.components.length * 16; // refno(2) + noun(2) + name(2) + padding(2) + instanceCount(4) + offset(4)
    const tubingsHeaderSize = data.tubings.length * 12; // refno(2) + name(2) + instanceCount(4) + offset(4)
    
    const totalSize = headerSize + colorSize + stringTableSize + 
                      componentsHeaderSize + tubingsHeaderSize + instancesSize;
    
    // 3. 写入数据
    const buffer = new ArrayBuffer(totalSize);
    const view = new DataView(buffer);
    const u8view = new Uint8Array(buffer);
    
    let offset = 0;
    
    // Header
    view.setUint32(offset, MAGIC, true); offset += 4;
    view.setUint32(offset, VERSION, true); offset += 4;
    view.setUint32(offset, 0, true); offset += 4; // flags (reserved)
    view.setUint32(offset, data.colors.length, true); offset += 4;
    view.setUint32(offset, data.components.length, true); offset += 4;
    view.setUint32(offset, data.tubings.length, true); offset += 4;
    view.setUint32(offset, strings.length, true); offset += 4;
    
    const colorOffset = offset;
    const stringTableOffset = colorOffset + colorSize;
    const componentsOffset = stringTableOffset + stringTableSize;
    const tubingsOffset = componentsOffset + componentsHeaderSize;
    const instancesOffset = tubingsOffset + tubingsHeaderSize;
    
    view.setUint32(offset, colorOffset, true); offset += 4;
    view.setUint32(offset, stringTableOffset, true); offset += 4;
    
    // Colors
    offset = colorOffset;
    data.colors.forEach(color => {
      color.forEach(c => {
        view.setFloat32(offset, c, true);
        offset += 4;
      });
    });
    
    // String Table
    offset = stringTableOffset;
    view.setUint32(offset, stringTableBytes.byteLength, true); offset += 4;
    u8view.set(stringTableBytes, offset);
    offset += stringTableBytes.byteLength;
    
    // Components Headers & Instances
    offset = componentsOffset;
    let instanceDataOffset = instancesOffset;
    
    data.components.forEach(comp => {
      view.setUint16(offset, stringToIndex.get(comp.refno)!, true); offset += 2;
      view.setUint16(offset, stringToIndex.get(comp.noun)!, true); offset += 2;
      view.setUint16(offset, comp.name ? stringToIndex.get(comp.name)! : 0xFFFF, true); offset += 2;
      view.setUint16(offset, 0, true); offset += 2; // padding
      view.setUint32(offset, comp.instances.length, true); offset += 4;
      view.setUint32(offset, instanceDataOffset, true); offset += 4;
      
      // Write instances
      comp.instances.forEach(inst => {
        view.setUint32(instanceDataOffset, stringToIndex.get(inst.geo_hash)!, true);
        instanceDataOffset += 4;
        
        for (let i = 0; i < 16; i++) {
          view.setFloat32(instanceDataOffset, inst.matrix[i], true);
          instanceDataOffset += 4;
        }
        
        view.setUint16(instanceDataOffset, inst.geo_index, true);
        instanceDataOffset += 2;
        view.setUint8(instanceDataOffset, inst.color_index);
        instanceDataOffset += 1;
        instanceDataOffset += 1; // padding
      });
    });
    
    // Tubings Headers & Instances
    offset = tubingsOffset;
    data.tubings.forEach(tub => {
      view.setUint16(offset, stringToIndex.get(tub.refno)!, true); offset += 2;
      view.setUint16(offset, stringToIndex.get(tub.name)!, true); offset += 2;
      view.setUint32(offset, tub.instances.length, true); offset += 4;
      view.setUint32(offset, instanceDataOffset, true); offset += 4;
      
      // Write instances
      tub.instances.forEach(inst => {
        view.setUint32(instanceDataOffset, stringToIndex.get(inst.geo_hash)!, true);
        instanceDataOffset += 4;
        
        for (let i = 0; i < 16; i++) {
          view.setFloat32(instanceDataOffset, inst.matrix[i], true);
          instanceDataOffset += 4;
        }
        
        view.setUint16(instanceDataOffset, inst.geo_index, true);
        instanceDataOffset += 2;
        view.setUint8(instanceDataOffset, inst.color_index);
        instanceDataOffset += 1;
        instanceDataOffset += 1; // padding
      });
    });
    
    return buffer;
  }
  
  /**
   * 解码二进制格式
   */
  static decode(buffer: ArrayBuffer): InstancesJSON {
    const view = new DataView(buffer);
    const u8view = new Uint8Array(buffer);
    const decoder = new TextDecoder();
    
    let offset = 0;
    
    // 读取 Header
    const magic = view.getUint32(offset, true); offset += 4;
    if (magic !== MAGIC) {
      throw new Error('Invalid binary instances format');
    }
    
    const version = view.getUint32(offset, true); offset += 4;
    if (version !== VERSION) {
      throw new Error(`Unsupported version: ${version}`);
    }
    
    offset += 4; // flags
    const colorCount = view.getUint32(offset, true); offset += 4;
    const componentCount = view.getUint32(offset, true); offset += 4;
    const tubingCount = view.getUint32(offset, true); offset += 4;
    const stringCount = view.getUint32(offset, true); offset += 4;
    
    const colorOffset = view.getUint32(offset, true); offset += 4;
    const stringTableOffset = view.getUint32(offset, true); offset += 4;
    
    // 读取 Colors
    offset = colorOffset;
    const colors: number[][] = [];
    for (let i = 0; i < colorCount; i++) {
      const color = [
        view.getFloat32(offset, true),
        view.getFloat32(offset + 4, true),
        view.getFloat32(offset + 8, true),
        view.getFloat32(offset + 12, true)
      ];
      offset += 16;
      colors.push(color);
    }
    
    // 读取 String Table
    offset = stringTableOffset;
    const stringTableSize = view.getUint32(offset, true); offset += 4;
    const stringTableBytes = u8view.slice(offset, offset + stringTableSize);
    const stringTableText = decoder.decode(stringTableBytes);
    const strings = stringTableText.split('\0');
    offset += stringTableSize;
    
    const generated_at = strings[0];
    
    // 读取 Components
    const components: ComponentJSON[] = [];
    for (let i = 0; i < componentCount; i++) {
      const refnoIdx = view.getUint16(offset, true); offset += 2;
      const nounIdx = view.getUint16(offset, true); offset += 2;
      const nameIdx = view.getUint16(offset, true); offset += 2;
      offset += 2; // padding
      const instanceCount = view.getUint32(offset, true); offset += 4;
      const instanceOffset = view.getUint32(offset, true); offset += 4;
      
      const instances: InstanceJSON[] = [];
      let instOffset = instanceOffset;
      
      for (let j = 0; j < instanceCount; j++) {
        const geoHashIdx = view.getUint32(instOffset, true); instOffset += 4;
        const matrix = new Array(16);
        for (let k = 0; k < 16; k++) {
          matrix[k] = view.getFloat32(instOffset, true);
          instOffset += 4;
        }
        const geoIndex = view.getUint16(instOffset, true); instOffset += 2;
        const colorIndex = view.getUint8(instOffset); instOffset += 1;
        instOffset += 1; // padding
        
        instances.push({
          geo_hash: strings[geoHashIdx],
          matrix,
          geo_index: geoIndex,
          color_index: colorIndex,
          uniforms: {
            noun: strings[nounIdx],
            refno: strings[refnoIdx]
          }
        });
      }
      
      components.push({
        refno: strings[refnoIdx],
        noun: strings[nounIdx],
        name: nameIdx === 0xFFFF ? null : strings[nameIdx],
        instances
      });
    }
    
    // 读取 Tubings
    const tubings: TubingJSON[] = [];
    for (let i = 0; i < tubingCount; i++) {
      const refnoIdx = view.getUint16(offset, true); offset += 2;
      const nameIdx = view.getUint16(offset, true); offset += 2;
      const instanceCount = view.getUint32(offset, true); offset += 4;
      const instanceOffset = view.getUint32(offset, true); offset += 4;
      
      const instances: InstanceJSON[] = [];
      let instOffset = instanceOffset;
      
      for (let j = 0; j < instanceCount; j++) {
        const geoHashIdx = view.getUint32(instOffset, true); instOffset += 4;
        const matrix = new Array(16);
        for (let k = 0; k < 16; k++) {
          matrix[k] = view.getFloat32(instOffset, true);
          instOffset += 4;
        }
        const geoIndex = view.getUint16(instOffset, true); instOffset += 2;
        const colorIndex = view.getUint8(instOffset); instOffset += 1;
        instOffset += 1; // padding
        
        instances.push({
          geo_hash: strings[geoHashIdx],
          matrix,
          geo_index: geoIndex,
          color_index: colorIndex,
          uniforms: {
            noun: 'TUBI',
            refno: strings[refnoIdx]
          }
        });
      }
      
      tubings.push({
        refno: strings[refnoIdx],
        name: strings[nameIdx],
        instances
      });
    }
    
    return {
      version: 1,
      generated_at,
      colors,
      components,
      tubings
    };
  }
  
  /**
   * 带 gzip 压缩的编码
   */
  static async encodeCompressed(data: InstancesJSON): Promise<Blob> {
    const binary = this.encode(data);
    const stream = new Blob([binary]).stream();
    const compressed = stream.pipeThrough(new CompressionStream('gzip'));
    return new Response(compressed).blob();
  }
  
  /**
   * 带 gzip 解压的解码
   */
  static async decodeCompressed(blob: Blob): Promise<InstancesJSON> {
    const stream = blob.stream().pipeThrough(new DecompressionStream('gzip'));
    const buffer = await new Response(stream).arrayBuffer();
    return this.decode(buffer);
  }
}

// 使用示例
/*
// 编码
const jsonData = await fetch('instances.json').then(r => r.json());
const binaryBuffer = BinaryInstancesCodec.encode(jsonData);
console.log('原始大小:', JSON.stringify(jsonData).length);
console.log('二进制大小:', binaryBuffer.byteLength);
console.log('压缩率:', (1 - binaryBuffer.byteLength / JSON.stringify(jsonData).length) * 100 + '%');

// 解码
const decoded = BinaryInstancesCodec.decode(binaryBuffer);

// 带 gzip 压缩
const compressed = await BinaryInstancesCodec.encodeCompressed(jsonData);
console.log('压缩后大小:', compressed.size);
console.log('总压缩率:', (1 - compressed.size / JSON.stringify(jsonData).length) * 100 + '%');

const decompressed = await BinaryInstancesCodec.decodeCompressed(compressed);
*/








