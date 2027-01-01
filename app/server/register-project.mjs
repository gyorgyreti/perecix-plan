import {Registry} from './project-registry.mjs';
const [registry,project,name]=process.argv.slice(2);
if(!registry||!project||!name)throw Error('Usage: register-project.mjs REGISTRY PROJECT NAME');
const db=new Registry(registry);
try{console.log(JSON.stringify(db.register(project,name)));}finally{db.close();}
