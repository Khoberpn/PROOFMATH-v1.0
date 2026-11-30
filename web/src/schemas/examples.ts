import { OperationId } from './types';

export interface EducationalExample {
  id: string;
  operationId: OperationId;
  title: string;
  description: string;
  vectorA?: string;
  vectorB?: string;
  matrixA?: string;
  matrixB?: string;
  linearA?: string;
  linearB?: string;
  statsText?: string;
  label?: string;
  unit?: string;
}

export const EDUCATIONAL_EXAMPLES: EducationalExample[] = [
  {
    id: 'ex-vec-add',
    operationId: 'vector.add',
    title: 'Example: Orthogonal Force Addition',
    description: 'Static teaching fixture: element-wise addition of two 3-component vectors.',
    vectorA: '1.5, -2.0, 4.25',
    vectorB: '2.5, 5.0, -1.25',
    label: 'Resultant Vector',
    unit: 'unitless',
  },
  {
    id: 'ex-vec-sub',
    operationId: 'vector.subtract',
    title: 'Example: Displacement Difference',
    description: 'Static teaching fixture: difference between two position vectors.',
    vectorA: '10, 20, 30',
    vectorB: '4, 15, 12',
    label: 'Delta Position',
  },
  {
    id: 'ex-vec-dot',
    operationId: 'vector.dot',
    title: 'Example: Inner Product [1, 2, 3] · [4, 5, 6]',
    description: 'Static teaching fixture from PRD Section 14.1 (expected dot product: 32).',
    vectorA: '1, 2, 3',
    vectorB: '4, 5, 6',
    label: 'Dot Product Fixture',
  },
  {
    id: 'ex-vec-norm',
    operationId: 'vector.norm',
    title: 'Example: 3-4-5 Right Triangle Norm',
    description: 'Static teaching fixture from PRD Section 14.1 (expected Euclidean norm: 5).',
    vectorA: '3, 4',
    label: '2-Norm Fixture',
  },
  {
    id: 'ex-mat-add',
    operationId: 'matrix.add',
    title: 'Example: 2×2 Matrix Sum',
    description: 'Static teaching fixture: element-wise addition of two 2×2 matrices.',
    matrixA: '1, 2\n3, 4',
    matrixB: '5, 6\n7, 8',
  },
  {
    id: 'ex-mat-sub',
    operationId: 'matrix.subtract',
    title: 'Example: 2×2 Matrix Difference',
    description: 'Static teaching fixture: element-wise subtraction of two 2×2 matrices.',
    matrixA: '10, 8\n6, 4',
    matrixB: '1, 2\n3, 4',
  },
  {
    id: 'ex-mat-mul',
    operationId: 'matrix.multiply',
    title: 'Example: 2×2 Matrix Product',
    description: 'Static teaching fixture from PRD Section 14.1 (expected [[19, 22], [43, 50]]).',
    matrixA: '1, 2\n3, 4',
    matrixB: '5, 6\n7, 8',
  },
  {
    id: 'ex-mat-trans',
    operationId: 'matrix.transpose',
    title: 'Example: 2×3 Rectangular Transpose',
    description: 'Static teaching fixture from PRD Section 14.1 (expected 3×2 transpose).',
    matrixA: '1, 2, 3\n4, 5, 6',
  },
  {
    id: 'ex-lin-well',
    operationId: 'linear.solve',
    title: 'Example: Well-Conditioned 2×2 System',
    description: 'Static teaching fixture from PRD Section 14.1 (expected x = [1.8, 1.4]).',
    linearA: '2, 1\n1, 3',
    linearB: '5, 6',
  },
  {
    id: 'ex-lin-near-singular',
    operationId: 'linear.solve',
    title: 'Example: Near-Singular System (Stability Warning)',
    description: 'Static teaching fixture demonstrating NEAR_SINGULAR warning under partial pivoting.',
    linearA: '1, 1\n1, 1.00000000000001',
    linearB: '2, 2.00000000000001',
  },
  {
    id: 'ex-stats-eight',
    operationId: 'stats.describe',
    title: 'Example: Eight-Sample Reference Dataset',
    description: 'Static teaching fixture from PRD Section 14.1 ([2, 4, 4, 4, 5, 5, 7, 9]).',
    statsText: '2, 4, 4, 4, 5, 5, 7, 9',
  },
  {
    id: 'ex-stats-single',
    operationId: 'stats.describe',
    title: 'Example: Singleton Dataset (n = 1)',
    description: 'Static teaching fixture showing undefined sample variance when n < 2.',
    statsText: '7',
  },
];
