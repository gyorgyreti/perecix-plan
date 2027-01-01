import type {Group} from 'three';
import type {ShapePart} from './geometry.mjs';
export function model(shapes:ShapePart[],options?:{quality?:"fast"|"visual";technical?:Record<string,unknown>;doorSide?:"left"|"right"}):Group;
