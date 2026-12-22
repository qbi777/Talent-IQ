// Compatibility shim: grading logic now lives in packages/core.
// Existing imports from './evaluationEngine' continue to resolve unchanged.
export * from '../../../packages/core/src/grading/MarkCalculation';
export * from '../../../packages/core/src/grading/EvaluationEngine';
