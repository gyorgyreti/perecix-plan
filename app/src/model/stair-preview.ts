import {orbitPreview} from './orbit-preview';
import {drawStairs} from './stair-view';
import type {StairPlan} from './staircase';

export function stairPreview(canvas:HTMLCanvasElement){
  return orbitPreview<StairPlan>(canvas,(model,plan)=>drawStairs(model,[plan]));
}
