import { Matrix4, Scene, Object3D, Mesh, Line, LineSegments, LineLoop, Points } from 'three';
import type { InstancedMesh, SkinnedMesh } from 'three';
import { GLTFExporter, type GLTFExporterOptions } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { clone as cloneSkinnedMesh } from 'three/examples/jsm/utils/SkeletonUtils.js';

export type GeometryLikeObject = (Mesh | Line | LineSegments | LineLoop | Points | InstancedMesh | SkinnedMesh) & {
  geometry?: unknown;
};

export interface CollectGeometryOptions {
  includeInvisible?: boolean;
  filter?: (object: GeometryLikeObject) => boolean;
}

const isGeometryLike = (object: Object3D): object is GeometryLikeObject => {
  const candidate = object as GeometryLikeObject;
  return Boolean(
    candidate.geometry &&
      (
        (candidate as Mesh).isMesh ||
        (candidate as Line).isLine ||
        (candidate as LineSegments).isLineSegments ||
        (candidate as LineLoop).isLineLoop ||
        (candidate as Points).isPoints ||
        (candidate as InstancedMesh).isInstancedMesh
      ),
  );
};

export function collectGeometryNodes(root: Object3D, options: CollectGeometryOptions = {}): GeometryLikeObject[] {
  const { includeInvisible = false, filter } = options;
  const collected: GeometryLikeObject[] = [];

  root.traverse((child) => {
    if (!includeInvisible && child.visible === false) {
      return;
    }

    if (!isGeometryLike(child)) {
      return;
    }

    if (filter && !filter(child)) {
      return;
    }

    collected.push(child);
  });

  return collected;
}

export interface ExportGLBOptions extends CollectGeometryOptions {
  exporterOptions?: GLTFExporterOptions;
  onBeforeAdd?: (source: GeometryLikeObject, clone: GeometryLikeObject) => void;
  targetScene?: Scene;
}

const reusableMatrix = new Matrix4();

const cloneForExport = (source: GeometryLikeObject): GeometryLikeObject => {
  const cloned = ((source as SkinnedMesh).isSkinnedMesh
    ? cloneSkinnedMesh(source as SkinnedMesh)
    : source.clone(true)) as GeometryLikeObject;

  source.updateMatrixWorld(true);

  cloned.traverse((child) => {
    child.matrixAutoUpdate = false;
  });

  reusableMatrix.copy(source.matrixWorld);
  cloned.matrix.copy(reusableMatrix);
  cloned.matrix.decompose(cloned.position, cloned.quaternion, cloned.scale);
  cloned.updateMatrixWorld(true);

  return cloned;
};

const ensureArrayBuffer = async (result: ArrayBuffer | Blob | Record<string, unknown>): Promise<ArrayBuffer> => {
  if (result instanceof ArrayBuffer) {
    return result;
  }

  if (typeof Blob !== 'undefined' && result instanceof Blob) {
    return await result.arrayBuffer();
  }

  const json = JSON.stringify(result);
  return new TextEncoder().encode(json).buffer;
};

export async function exportObjectToGLB(root: Object3D, options: ExportGLBOptions = {}): Promise<ArrayBuffer> {
  const { exporterOptions, onBeforeAdd, targetScene, ...collectOptions } = options;
  const geometries = collectGeometryNodes(root, collectOptions);

  const exportScene = targetScene ?? new Scene();

  const clones: Object3D[] = [];

  for (const geometryObject of geometries) {
    const cloned = cloneForExport(geometryObject);
    onBeforeAdd?.(geometryObject, cloned);
    exportScene.add(cloned);
    clones.push(cloned);
  }

  const exporter = new GLTFExporter();
  const parseOptions: GLTFExporterOptions = { binary: true, ...exporterOptions };

  try {
    return await new Promise<ArrayBuffer>((resolve, reject) => {
      exporter.parse(
        exportScene,
        async (result) => {
          try {
            const buffer = await ensureArrayBuffer(result as ArrayBuffer | Blob | Record<string, unknown>);
            resolve(buffer);
          } catch (error) {
            reject(error);
          }
        },
        (error) => reject(error),
        parseOptions,
      );
    });
  } finally {
    for (const clone of clones) {
      clone.removeFromParent();
    }
  }
}
