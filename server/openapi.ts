type Verb='get'|'post'|'put'|'delete'
type Schema=Record<string,unknown>
const str={type:'string'}
const integer={type:'integer'}
const nullable={type:['string','null']}
const boolean={type:'boolean'}
const enumOf=(...values:string[])=>({type:'string',enum:values})
const object=(properties:Record<string,Schema>,required=Object.keys(properties))=>({type:'object',properties,required,additionalProperties:false})
const version={version:integer}
const name={name:str}
const money={type:'integer',minimum:1,maximum:100000000000}
const role=enumOf('admin','manager','staff','viewer')
const approvalRole=enumOf('admin','manager','staff')
const apiTarget=enumOf('health','inventory','webhook')
const body={
  name:object(name),
  nameVersion:object({...name,...version}),
  member:object({...name,role,department_id:nullable}),
  memberVersion:object({...name,role,department_id:nullable,...version}),
  version:object(version),
  role:object({role}),
  csv:object({csv:str}),
  transaction:object({memo:str,amount_minor:money,source_id:nullable,destination_id:nullable,category_id:nullable,
    department_id:nullable,payment_reference:nullable,accounting_date:{type:'string',format:'date'}}),
  budget:object({category_id:str,department_id:str,period:str,limit_minor:money}),
  payment:object({reference:str,amount_minor:money,paid_on:{type:'string',format:'date'}}),
  product:object({name:str,sku:str,category_id:str,supplier_id:nullable,reorder_point:integer}),
  movement:object({product_id:str,kind:enumOf('receipt','issue','transfer','adjustment','count'),from_id:nullable,to_id:nullable,
    quantity:integer,expected_sequence:integer,reason:str},['product_id','kind','from_id','to_id','quantity','reason']),
  workflow:object({name:str,rules:{type:'array',items:object({minimum_minor:integer,position:integer,role:approvalRole,sla_hours:integer})}}),
  approval:object({title:str,description:str,type_id:str,amount_minor:integer}),
  action:object({...version,note:str},['version']),
  decision:object({...version,note:str,task_role:approvalRole},['version','task_role']),
  delegate:object({delegate:approvalRole,hours:integer}),
  ticket:object({title:str,description:str,kind:enumOf('incident','service_request','bug'),impact:integer,urgency:integer}),
  ticketAction:object({...version,resolution:str,root_cause:str},['version']),
  assignment:object({...version,assignee_id:nullable}),
  comment:object({body:str,private:boolean},['body']),
  policy:object({...version,resolution_hours:integer}),
  article:object({title:str,body:str}),
  endpoint:object({name:str,target:apiTarget,enabled:boolean}),
  playground:object({endpoint_id:str,payload:{oneOf:[object({}),object({event:enumOf('purchase.approved','ticket.resolved','stock.received'),
    scenario:enumOf('success','temporary_failure','permanent_failure')})]}},['endpoint_id']),
}
const withVersion=(schema:{properties:Record<string,Schema>})=>object({...schema.properties,...version})
const paths: Record<string,Partial<Record<Verb,unknown>>>={}
function add(path:string,method:Verb,summary:string,options:{body?:Schema;access?:string;created?:boolean;query?:string[];csv?:boolean}={}) {
  const {body,access='All demo roles',created,query=[],csv}=options
  const mutating=method!=='get'
  const parameters=[
    ...[...path.matchAll(/\{([^}]+)\}/g)].map(match=>({name:match[1],in:'path',required:true,schema:str})),
    ...query.map(name=>({name,in:'query',required:name==='version',schema:['page','pageSize','version'].includes(name)?integer:str})),
  ]
  const content=(ref:string)=>({'application/json':{schema:{$ref:'#/components/schemas/'+ref}}})
  const responses:Record<string,unknown>={ [created?'201':'200']:{
    description:created?'Created':'Success',
    content:csv?{'text/csv':{schema:str}}:content('Success'),
  } }
  if(path==='/session'&&method==='post')responses['201']=responses['200']
  for(const [code,description] of [[400,'Validation error'],[401,'Session expired'],[403,'Forbidden'],[404,'Not found'],
    [409,'Conflicting state or version'],[413,'Request too large'],[429,'Limit reached'],[503,'Service unavailable']]){
    responses[code]={description,content:content('Failure')}
  }
  paths[path]??={}
  paths[path][method]={
    summary,description:'Access: '+access,parameters,
    security:access==='Public'?[]:[mutating?{DemoCookie:[],Csrf:[]}:{DemoCookie:[]}],
    ...(body?{requestBody:{required:true,content:{'application/json':{schema:body}}}}:{}),responses,
  }
}
const collectionQuery=['q','page','pageSize','sort']
function crud(path:string,label:string,form:Schema,edit:Schema,access='Admin'){
  add(path,'get','List '+label,{query:collectionQuery})
  add(path+'/{id}','get','Read '+label)
  add(path,'post','Create '+label,{body:form,access,created:true})
  add(path+'/{id}','put','Update '+label,{body:edit,access})
  add(path+'/{id}','delete','Delete '+label,{query:['version'],access})
}
const writers='Admin, Manager, Staff'
const managers='Admin, Manager'
add('/health','get','Database readiness',{access:'Public'})
add('/openapi.json','get','OpenAPI document',{access:'Public'})
add('/session','post','Open or resume demo session',{access:'Public'})
add('/session','get','Read current demo session')
add('/session/role','put','Select sandbox role',{body:body.role})
add('/session/reset','post','Reset the current workspace',{access:'Admin'})
add('/profile','get','Read the active demo profile')
add('/notifications','get','List notifications')
add('/notifications/{id}','put','Mark notification read')
add('/audit','get','Read workspace audit',{access:managers})
for(const route of ['departments','master-data','finance/accounts','finance/categories','inventory/categories','inventory/suppliers','inventory/warehouses']){
  crud('/'+route,route,body.name,body.nameVersion)
  add('/'+route+'/export.csv','get','Export directory records',{csv:true})
  add('/'+route+'/bulk-delete','post','Delete versioned records in one operation',{
    body:object({records:{type:'array',items:object({id:str,version:integer})}}),access:'Admin',
  })
}
crud('/members','members',body.member,body.memberVersion)
add('/members/export.csv','get','Export members',{csv:true})
add('/members/bulk-delete','post','Delete versioned members in one operation',{
  body:object({records:{type:'array',items:object({id:str,version:integer})}}),access:'Admin',
})
crud('/finance/transactions','transactions',body.transaction,withVersion(body.transaction),writers)
add('/finance/transactions','get','Search and filter the financial journal',{query:['q','state','page','sort']})
for(const action of ['submit','approve','post','reverse']){
  add('/finance/transactions/{id}/'+action,'post',action+' transaction',{
    ...(action==='reverse'?{}:{body:body.version}),access:action==='submit'?writers:managers,
  })
}
add('/finance/transactions/{id}/payments','get','Read payment records')
add('/finance/transactions/{id}/payments','post','Record payment allocation',{body:body.payment,access:managers})
add('/finance/budgets','post','Create budget',{body:body.budget,created:true,access:managers})
add('/finance/budgets/{id}','put','Update budget',{body:withVersion(body.budget),access:managers})
add('/finance/budgets/{id}','delete','Delete budget',{query:['version'],access:managers})
add('/finance/report','get','Account balances, budget usage and monthly totals')
add('/finance/csv','get','Export financial journal',{csv:true})
add('/finance/csv','post','Import validated drafts',{body:body.csv,created:true,access:writers})
crud('/inventory/products','products',body.product,withVersion(body.product),managers)
add('/inventory/products','get','List products',{query:['q','page','sort']})
add('/inventory/movements','post','Record stock movement',{body:body.movement,created:true,access:writers})
add('/inventory/stock/{id}','get','Stock balance and product stock card')
add('/inventory/report','get','Inventory totals and reorder thresholds')
add('/approvals/types','get','List request types')
add('/approvals/types/{id}','get','Read request type and matrix')
add('/approvals/types','post','Create approval matrix',{body:body.workflow,access:'Admin',created:true})
add('/approvals/types/{id}','put','Publish next workflow version',{body:withVersion(body.workflow),access:'Admin'})
add('/approvals/requests','get','List or filter approval queues',{query:['view','q','page']})
add('/approvals/requests','post','Create request',{body:body.approval,access:writers,created:true})
add('/approvals/requests/{id}','get','Read request tasks and timeline')
add('/approvals/requests/{id}','put','Edit owned draft or returned request',{body:withVersion(body.approval),access:writers})
for(const action of ['submit','approve','reject','return','cancel']){
  add('/approvals/requests/{id}/'+action,'post',action+' request',{body:['submit','cancel'].includes(action)?body.action:body.decision,access:writers})
}
add('/approvals/delegations','get','List current delegations',{access:writers})
add('/approvals/delegations','put','Delegate authority temporarily',{body:body.delegate,access:writers})
add('/approvals/delegations','delete','Revoke own delegation',{access:writers})
add('/approvals/report','get','Approval SLA outcomes',{access:managers})
crud('/desk/tickets','tickets',body.ticket,withVersion(body.ticket),writers)
add('/desk/tickets','get','Filter and sort tickets',{query:[...collectionQuery,'state','kind']})
add('/desk/tickets/{id}','delete','Soft-delete eligible ticket',{query:['version'],access:managers})
for(const action of ['start','resolve','close','reopen']){
  add('/desk/tickets/{id}/'+action,'post',action+' ticket',{body:body.ticketAction,access:writers})
}
add('/desk/tickets/{id}/assignment','put','Assign ticket',{body:body.assignment,access:managers})
add('/desk/tickets/{id}/comments','get','List visible comments')
add('/desk/tickets/{id}/comments','post','Add comment or internal note',{body:body.comment,created:true,access:writers})
add('/desk/policies','get','List SLA policy targets')
add('/desk/policies/{priority}','put','Update SLA target',{body:body.policy,access:'Admin'})
add('/desk/report','get','Service desk SLA and workload summary')
crud('/desk/articles','knowledge base articles',body.article,withVersion(body.article),managers)
add('/desk/articles','get','Search knowledge base',{query:['q']})
crud('/integrations/endpoints','endpoints',body.endpoint,withVersion(body.endpoint),managers)
add('/integrations/endpoints','get','Search endpoints',{query:['q']})
add('/integrations/targets','get','List approved internal endpoints')
add('/integrations/playground','post','Run approved internal operation',{body:body.playground,created:true,access:writers})
add('/integrations/runs','get','Filter request history',{query:['page','outcome','correlation']})
add('/integrations/runs/{id}','get','Read normalized integration request and response')
add('/integrations/runs/{id}/retry','post','Retry eligible failed request',{created:true,access:managers})
add('/integrations/report','get','Success rate, average and maximum latency')
export const openapi={
  openapi:'3.1.0',info:{title:'Enterprise Portfolio Demo API',version:'4.0.0'},
  servers:[{url:'/api/v1'}],paths,
  components:{
    securitySchemes:{
      DemoCookie:{type:'apiKey',in:'cookie',name:'__Host-portfolio-v4'},
      Csrf:{type:'apiKey',in:'header',name:'X-CSRF-Token'},
    },
    schemas:{
      Success:{type:'object',required:['data','requestId'],properties:{data:{},requestId:str,pagination:object({page:integer,pageSize:integer,total:integer})}},
      Failure:object({error:object({code:str,details:{}},['code']),requestId:str}),
    },
  },
}
