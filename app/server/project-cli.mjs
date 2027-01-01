import { resolve } from 'node:path';
import { createProject, ProjectStore } from './project-store.mjs';
import { sampleBuilding } from '../src/model/building.ts';

const [action,path]=process.argv.slice(2);
if(!path || !['create','sample','read'].includes(action)) {
  console.error('Usage: node project-cli.mjs create|sample|read <project.sqlite>');process.exit(2);
}
try {
  if(action==='create'||action==='sample') createProject(resolve(path),action==='sample'?sampleBuilding():undefined);
  const store=new ProjectStore(resolve(path),{readOnly:true});
  console.log(JSON.stringify(store.read(),null,2));store.close();
} catch(error){console.error(error.message);process.exitCode=1;}
