#!/usr/bin/env python3
"""
对比 mm 单位的 Instanced Prepack 和原始 GLB
"""

import json
import sys
from pathlib import Path

def transform_point(matrix, point):
    """使用 4x4 矩阵变换点"""
    x, y, z = point
    return (
        matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12],
        matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13],
        matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14],
    )

def analyze_prepack(base_path):
    """分析 Instanced Prepack"""
    manifest_path = base_path / "manifest.json"
    geo_path = base_path / "geometry_manifest.json"
    inst_path = base_path / "instances.json"
    
    with open(manifest_path) as f:
        manifest = json.load(f)
    with open(geo_path) as f:
        geo_manifest = json.load(f)
    with open(inst_path) as f:
        inst_manifest = json.load(f)
    
    print(f"📦 Instanced Prepack (mm) 统计:")
    print(f"  单位转换: {manifest['unit_conversion']}")
    print(f"  唯一几何体: {manifest['stats']['unique_geometries']}")
    print(f"  总实例数: {manifest['stats']['total_instances']}")
    print(f"  元件实例: {manifest['stats']['component_instances']}")
    print(f"  管道实例: {manifest['stats']['tubing_instances']}")
    
    # 计算包围盒
    min_x = min_y = min_z = float('inf')
    max_x = max_y = max_z = float('-inf')
    triangle_count = 0
    
    # 处理元件实例
    for component in inst_manifest['components']:
        for instance in component['instances']:
            geo = next((g for g in geo_manifest['geometries'] if g['geo_hash'] == instance['geo_hash']), None)
            if geo and geo.get('bounding_box'):
                bbox = geo['bounding_box']
                local_min = bbox['min']
                local_max = bbox['max']
                matrix = instance['matrix']
                
                # 变换包围盒的8个顶点
                corners = [
                    [local_min[0], local_min[1], local_min[2]],
                    [local_max[0], local_min[1], local_min[2]],
                    [local_min[0], local_max[1], local_min[2]],
                    [local_max[0], local_max[1], local_min[2]],
                    [local_min[0], local_min[1], local_max[2]],
                    [local_max[0], local_min[1], local_max[2]],
                    [local_min[0], local_max[1], local_max[2]],
                    [local_max[0], local_max[1], local_max[2]],
                ]
                
                for corner in corners:
                    x, y, z = transform_point(matrix, corner)
                    min_x = min(min_x, x)
                    min_y = min(min_y, y)
                    min_z = min(min_z, z)
                    max_x = max(max_x, x)
                    max_y = max(max_y, y)
                    max_z = max(max_z, z)
                
                triangle_count += geo['triangle_count']
    
    # 处理管道实例
    for tubing in inst_manifest['tubings']:
        for instance in tubing['instances']:
            geo = next((g for g in geo_manifest['geometries'] if g['geo_hash'] == instance['geo_hash']), None)
            if geo and geo.get('bounding_box'):
                bbox = geo['bounding_box']
                local_min = bbox['min']
                local_max = bbox['max']
                matrix = instance['matrix']
                
                corners = [
                    [local_min[0], local_min[1], local_min[2]],
                    [local_max[0], local_min[1], local_min[2]],
                    [local_min[0], local_max[1], local_min[2]],
                    [local_max[0], local_max[1], local_min[2]],
                    [local_min[0], local_min[1], local_max[2]],
                    [local_max[0], local_min[1], local_max[2]],
                    [local_min[0], local_max[1], local_max[2]],
                    [local_max[0], local_max[1], local_max[2]],
                ]
                
                for corner in corners:
                    x, y, z = transform_point(matrix, corner)
                    min_x = min(min_x, x)
                    min_y = min(min_y, y)
                    min_z = min(min_z, z)
                    max_x = max(max_x, x)
                    max_y = max(max_y, y)
                    max_z = max(max_z, z)
                
                triangle_count += geo['triangle_count']
    
    size_x = max_x - min_x
    size_y = max_y - min_y
    size_z = max_z - min_z
    center_x = (min_x + max_x) / 2
    center_y = (min_y + max_y) / 2
    center_z = (min_z + max_z) / 2
    
    return {
        'size': (size_x, size_y, size_z),
        'center': (center_x, center_y, center_z),
        'min': (min_x, min_y, min_z),
        'max': (max_x, max_y, max_z),
        'triangle_count': triangle_count,
        'mesh_count': len(geo_manifest['geometries']),
        'instance_count': manifest['stats']['total_instances'],
    }

def analyze_glb():
    """分析原始 GLB - 使用之前对比页面的数据"""
    # 从之前的对比结果我们知道 GLB 的数据
    return {
        'size': (316.0, 6100.0, 981.0),
        'center': (116280.0, 745710.0, 49580.5),
        'min': (116122.0, 742660.0, 49090.0),
        'max': (116438.0, 748760.0, 50071.0),
        'triangle_count': 3062,
        'mesh_count': 59,
        'instance_count': 'N/A',
    }

def main():
    base_path = Path("/Volumes/DPC/work/plant-code/instanced-mesh/public/bundles/21491_18946_mm")
    
    print("🔍 开始对比分析...\n")
    
    try:
        prepack = analyze_prepack(base_path)
        glb = analyze_glb()
        
        print(f"\n📦 包围盒信息:")
        print(f"  大小: {prepack['size'][0]:.2f} x {prepack['size'][1]:.2f} x {prepack['size'][2]:.2f}")
        print(f"  中心: ({prepack['center'][0]:.2f}, {prepack['center'][1]:.2f}, {prepack['center'][2]:.2f})")
        print(f"  最小值: ({prepack['min'][0]:.2f}, {prepack['min'][1]:.2f}, {prepack['min'][2]:.2f})")
        print(f"  最大值: ({prepack['max'][0]:.2f}, {prepack['max'][1]:.2f}, {prepack['max'][2]:.2f})")
        print(f"  三角形数: {prepack['triangle_count']}")
        
        print(f"\n📦 原始 GLB 信息:")
        print(f"  大小: {glb['size'][0]:.2f} x {glb['size'][1]:.2f} x {glb['size'][2]:.2f}")
        print(f"  中心: ({glb['center'][0]:.2f}, {glb['center'][1]:.2f}, {glb['center'][2]:.2f})")
        print(f"  最小值: ({glb['min'][0]:.2f}, {glb['min'][1]:.2f}, {glb['min'][2]:.2f})")
        print(f"  最大值: ({glb['max'][0]:.2f}, {glb['max'][1]:.2f}, {glb['max'][2]:.2f})")
        print(f"  三角形数: {glb['triangle_count']}")
        
        # 计算差异
        size_diff = (
            prepack['size'][0] - glb['size'][0],
            prepack['size'][1] - glb['size'][1],
            prepack['size'][2] - glb['size'][2],
        )
        center_diff = (
            prepack['center'][0] - glb['center'][0],
            prepack['center'][1] - glb['center'][1],
            prepack['center'][2] - glb['center'][2],
        )
        
        size_diff_length = (size_diff[0]**2 + size_diff[1]**2 + size_diff[2]**2)**0.5
        center_diff_length = (center_diff[0]**2 + center_diff[1]**2 + center_diff[2]**2)**0.5
        
        print(f"\n📊 差异分析:")
        print(f"  大小差异: {size_diff[0]:.2f} x {size_diff[1]:.2f} x {size_diff[2]:.2f}")
        print(f"  大小差异距离: {size_diff_length:.2f}")
        print(f"  中心差异: ({center_diff[0]:.2f}, {center_diff[1]:.2f}, {center_diff[2]:.2f})")
        print(f"  中心距离: {center_diff_length:.2f}")
        print(f"  三角形差异: {abs(prepack['triangle_count'] - glb['triangle_count'])}")
        
        # 判断一致性
        size_match = size_diff_length < 1.0
        center_match = center_diff_length < 1.0
        triangle_match = abs(prepack['triangle_count'] - glb['triangle_count']) < 1
        
        print(f"\n✅ 一致性检查:")
        print(f"  包围盒大小: {'✅ 一致' if size_match else '❌ 不一致'} (差异: {size_diff_length:.2f})")
        print(f"  包围盒中心: {'✅ 一致' if center_match else '❌ 不一致'} (差异: {center_diff_length:.2f})")
        print(f"  三角形数: {'✅ 一致' if triangle_match else '❌ 不一致'} (差异: {abs(prepack['triangle_count'] - glb['triangle_count'])})")
        
        # 问题分析
        if not size_match or not center_match:
            print(f"\n⚠️  问题分析:")
            if size_diff_length > 100:
                print("  ❌ 包围盒大小差异过大！可能的原因：")
                print("     1. 单位转换问题 - 检查是否真的使用了 mm -> mm")
                print("     2. 矩阵编码问题 - 检查 encode_matrix 函数")
                print("     3. 包围盒计算问题 - 检查几何体的 bounding_box 是否正确")
            elif size_diff_length > 1.0:
                print("  ⚠️  包围盒大小存在小差异，可能是：")
                print("     1. 浮点数精度问题")
                print("     2. 包围盒计算方法不同")
            
            if center_diff_length > 100:
                print("  ❌ 包围盒中心差异过大！可能的原因：")
                print("     1. 平移矩阵处理不正确")
                print("     2. 坐标系统差异")
                print("     3. 实例矩阵应用错误")
            elif center_diff_length > 1.0:
                print("  ⚠️  包围盒中心存在小差异，可能是：")
                print("     1. 浮点数精度问题")
                print("     2. 矩阵计算顺序不同")
        else:
            print("\n✅ 两个模型完全一致！")
        
    except Exception as e:
        print(f"❌ 分析失败: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)

if __name__ == "__main__":
    main()



