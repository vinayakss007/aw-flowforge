// src/connectors/registry.ts
import type { ConnectorMeta } from '../types/workflow';

export const CONNECTOR_REGISTRY: ConnectorMeta[] = [
  // COMMUNICATION
  { type:'slack', label:'Slack', icon:'💬', color:'#4A154B', category:'communication',
    credentialSchema:[{name:'botToken',label:'Bot Token',type:'password',required:true}],
    actions:[
      {id:'send_message',label:'Send Message',fields:[{name:'channel',label:'Channel',type:'string',required:true},{name:'text',label:'Message',type:'text',required:true},{name:'blocks',label:'Block Kit JSON',type:'json'}]},
      {id:'create_channel',label:'Create Channel',fields:[{name:'name',label:'Name',type:'string',required:true},{name:'is_private',label:'Private',type:'boolean',default:false}]},
      {id:'upload_file',label:'Upload File',fields:[{name:'channels',label:'Channels',type:'string',required:true},{name:'content',label:'Content',type:'text'},{name:'filename',label:'Filename',type:'string'}]},
      {id:'get_user',label:'Get User',fields:[{name:'user',label:'User ID or Email',type:'string',required:true}]},
    ]},
  { type:'discord', label:'Discord', icon:'🎮', color:'#5865F2', category:'communication',
    credentialSchema:[{name:'botToken',label:'Bot Token',type:'password',required:true}],
    actions:[
      {id:'send_message',label:'Send Message',fields:[{name:'channelId',label:'Channel ID',type:'string',required:true},{name:'content',label:'Content',type:'text',required:true},{name:'embeds',label:'Embeds JSON',type:'json'}]},
      {id:'webhook',label:'Webhook Message',fields:[{name:'webhookUrl',label:'Webhook URL',type:'string',required:true},{name:'content',label:'Content',type:'text'},{name:'username',label:'Username',type:'string'}]},
    ]},
  { type:'gmail', label:'Gmail', icon:'📧', color:'#EA4335', category:'communication',
    credentialSchema:[{name:'refreshToken',label:'OAuth Refresh Token',type:'password',required:true},{name:'clientId',label:'Client ID',type:'string',required:true},{name:'clientSecret',label:'Client Secret',type:'password',required:true}],
    actions:[
      {id:'send_email',label:'Send Email',fields:[{name:'to',label:'To',type:'string',required:true},{name:'cc',label:'CC',type:'string'},{name:'subject',label:'Subject',type:'string',required:true},{name:'body',label:'Body (HTML)',type:'text',required:true}]},
      {id:'get_emails',label:'Get Emails',fields:[{name:'query',label:'Search Query',type:'string'},{name:'maxResults',label:'Max',type:'number',default:10}]},
    ]},
  { type:'sendgrid', label:'SendGrid', icon:'✉️', color:'#1A82E2', category:'communication',
    credentialSchema:[{name:'apiKey',label:'API Key',type:'password',required:true}],
    actions:[
      {id:'send_email',label:'Send Email',fields:[{name:'to',label:'To',type:'string',required:true},{name:'from',label:'From',type:'string',required:true},{name:'subject',label:'Subject',type:'string',required:true},{name:'html',label:'HTML Body',type:'text'},{name:'templateId',label:'Template ID',type:'string'}]},
    ]},
  { type:'twilio', label:'Twilio', icon:'📱', color:'#F22F46', category:'communication',
    credentialSchema:[{name:'accountSid',label:'Account SID',type:'string',required:true},{name:'authToken',label:'Auth Token',type:'password',required:true}],
    actions:[
      {id:'send_sms',label:'Send SMS',fields:[{name:'to',label:'To',type:'string',required:true},{name:'from',label:'From',type:'string',required:true},{name:'body',label:'Message',type:'text',required:true}]},
      {id:'make_call',label:'Make Call',fields:[{name:'to',label:'To',type:'string',required:true},{name:'from',label:'From',type:'string',required:true},{name:'twiml',label:'TwiML',type:'text'}]},
    ]},
  { type:'telegram', label:'Telegram', icon:'✈️', color:'#2CA5E0', category:'communication',
    credentialSchema:[{name:'botToken',label:'Bot Token',type:'password',required:true}],
    actions:[
      {id:'send_message',label:'Send Message',fields:[{name:'chatId',label:'Chat ID',type:'string',required:true},{name:'text',label:'Text',type:'text',required:true},{name:'parseMode',label:'Parse Mode',type:'select',options:[{label:'HTML',value:'HTML'},{label:'Markdown',value:'Markdown'}]}]},
    ]},
  // PRODUCTIVITY
  { type:'notion', label:'Notion', icon:'📝', color:'#000000', category:'productivity',
    credentialSchema:[{name:'apiKey',label:'Integration Token',type:'password',required:true}],
    actions:[
      {id:'create_page',label:'Create Page',fields:[{name:'parentId',label:'Parent DB/Page ID',type:'string',required:true},{name:'title',label:'Title',type:'string',required:true},{name:'properties',label:'Properties JSON',type:'json'}]},
      {id:'query_database',label:'Query Database',fields:[{name:'databaseId',label:'Database ID',type:'string',required:true},{name:'filter',label:'Filter JSON',type:'json'},{name:'sorts',label:'Sorts JSON',type:'json'},{name:'pageSize',label:'Page Size',type:'number',default:10}]},
      {id:'update_page',label:'Update Page',fields:[{name:'pageId',label:'Page ID',type:'string',required:true},{name:'properties',label:'Properties JSON',type:'json',required:true}]},
    ]},
  { type:'airtable', label:'Airtable', icon:'🗃️', color:'#18BFFF', category:'productivity',
    credentialSchema:[{name:'apiKey',label:'Personal Access Token',type:'password',required:true}],
    actions:[
      {id:'list_records',label:'List Records',fields:[{name:'baseId',label:'Base ID',type:'string',required:true},{name:'tableId',label:'Table',type:'string',required:true},{name:'filterByFormula',label:'Filter',type:'string'},{name:'maxRecords',label:'Max',type:'number',default:100}]},
      {id:'create_record',label:'Create Record',fields:[{name:'baseId',label:'Base ID',type:'string',required:true},{name:'tableId',label:'Table',type:'string',required:true},{name:'fields',label:'Fields JSON',type:'json',required:true}]},
      {id:'update_record',label:'Update Record',fields:[{name:'baseId',label:'Base ID',type:'string',required:true},{name:'tableId',label:'Table',type:'string',required:true},{name:'recordId',label:'Record ID',type:'string',required:true},{name:'fields',label:'Fields JSON',type:'json',required:true}]},
      {id:'delete_record',label:'Delete Record',fields:[{name:'baseId',label:'Base ID',type:'string',required:true},{name:'tableId',label:'Table',type:'string',required:true},{name:'recordId',label:'Record ID',type:'string',required:true}]},
    ]},
  { type:'google_sheets', label:'Google Sheets', icon:'📊', color:'#34A853', category:'productivity',
    credentialSchema:[{name:'refreshToken',label:'Refresh Token',type:'password',required:true},{name:'clientId',label:'Client ID',type:'string',required:true},{name:'clientSecret',label:'Client Secret',type:'password',required:true}],
    actions:[
      {id:'read_rows',label:'Read Rows',fields:[{name:'spreadsheetId',label:'Spreadsheet ID',type:'string',required:true},{name:'range',label:'Range',type:'string',required:true,placeholder:'Sheet1!A1:D100'}]},
      {id:'append_rows',label:'Append Rows',fields:[{name:'spreadsheetId',label:'Spreadsheet ID',type:'string',required:true},{name:'range',label:'Range',type:'string',required:true},{name:'values',label:'Values (2D JSON)',type:'json',required:true}]},
      {id:'update_cell',label:'Update Cell',fields:[{name:'spreadsheetId',label:'Spreadsheet ID',type:'string',required:true},{name:'range',label:'Cell',type:'string',required:true},{name:'value',label:'Value',type:'expression'}]},
    ]},
  { type:'jira', label:'Jira', icon:'🔷', color:'#0052CC', category:'productivity',
    credentialSchema:[{name:'domain',label:'Domain',type:'string',required:true},{name:'email',label:'Email',type:'string',required:true},{name:'apiToken',label:'API Token',type:'password',required:true}],
    actions:[
      {id:'create_issue',label:'Create Issue',fields:[{name:'project',label:'Project Key',type:'string',required:true},{name:'summary',label:'Summary',type:'string',required:true},{name:'description',label:'Description',type:'text'},{name:'issueType',label:'Type',type:'select',options:[{label:'Story',value:'Story'},{label:'Bug',value:'Bug'},{label:'Task',value:'Task'}]},{name:'priority',label:'Priority',type:'select',options:[{label:'Low',value:'Low'},{label:'Medium',value:'Medium'},{label:'High',value:'High'}]}]},
      {id:'update_issue',label:'Update Issue',fields:[{name:'issueId',label:'Issue ID',type:'string',required:true},{name:'status',label:'Transition',type:'string'},{name:'comment',label:'Comment',type:'text'}]},
      {id:'search_issues',label:'Search (JQL)',fields:[{name:'jql',label:'JQL',type:'string',required:true},{name:'maxResults',label:'Max',type:'number',default:20}]},
    ]},
  { type:'linear', label:'Linear', icon:'◈', color:'#5E6AD2', category:'productivity',
    credentialSchema:[{name:'apiKey',label:'API Key',type:'password',required:true}],
    actions:[
      {id:'create_issue',label:'Create Issue',fields:[{name:'teamId',label:'Team ID',type:'string',required:true},{name:'title',label:'Title',type:'string',required:true},{name:'description',label:'Description',type:'text'},{name:'priority',label:'Priority (0-4)',type:'number',default:0}]},
      {id:'search_issues',label:'Search',fields:[{name:'query',label:'Query',type:'string',required:true},{name:'limit',label:'Limit',type:'number',default:10}]},
    ]},
  { type:'trello', label:'Trello', icon:'📋', color:'#0052CC', category:'productivity',
    credentialSchema:[{name:'apiKey',label:'API Key',type:'string',required:true},{name:'token',label:'Token',type:'password',required:true}],
    actions:[
      {id:'create_card',label:'Create Card',fields:[{name:'listId',label:'List ID',type:'string',required:true},{name:'name',label:'Name',type:'string',required:true},{name:'desc',label:'Description',type:'text'},{name:'due',label:'Due Date',type:'string'}]},
      {id:'update_card',label:'Update Card',fields:[{name:'cardId',label:'Card ID',type:'string',required:true},{name:'name',label:'Name',type:'string'},{name:'closed',label:'Archive',type:'boolean'}]},
      {id:'get_board',label:'Get Board',fields:[{name:'boardId',label:'Board ID',type:'string',required:true}]},
    ]},
  // DEVELOPER
  { type:'github', label:'GitHub', icon:'🐙', color:'#24292E', category:'developer',
    credentialSchema:[{name:'token',label:'Personal Access Token',type:'password',required:true}],
    actions:[
      {id:'create_issue',label:'Create Issue',fields:[{name:'owner',label:'Owner',type:'string',required:true},{name:'repo',label:'Repo',type:'string',required:true},{name:'title',label:'Title',type:'string',required:true},{name:'body',label:'Body',type:'text'},{name:'labels',label:'Labels JSON',type:'json'}]},
      {id:'create_pr',label:'Create PR',fields:[{name:'owner',label:'Owner',type:'string',required:true},{name:'repo',label:'Repo',type:'string',required:true},{name:'title',label:'Title',type:'string',required:true},{name:'head',label:'Head',type:'string',required:true},{name:'base',label:'Base',type:'string',default:'main'}]},
      {id:'get_repo',label:'Get Repo',fields:[{name:'owner',label:'Owner',type:'string',required:true},{name:'repo',label:'Repo',type:'string',required:true}]},
      {id:'create_release',label:'Create Release',fields:[{name:'owner',label:'Owner',type:'string',required:true},{name:'repo',label:'Repo',type:'string',required:true},{name:'tagName',label:'Tag',type:'string',required:true},{name:'name',label:'Name',type:'string'},{name:'body',label:'Notes',type:'text'}]},
      {id:'trigger_workflow',label:'Trigger Action',fields:[{name:'owner',label:'Owner',type:'string',required:true},{name:'repo',label:'Repo',type:'string',required:true},{name:'workflowId',label:'Workflow',type:'string',required:true},{name:'ref',label:'Branch',type:'string',default:'main'},{name:'inputs',label:'Inputs JSON',type:'json'}]},
    ]},
  { type:'gitlab', label:'GitLab', icon:'🦊', color:'#FC6D26', category:'developer',
    credentialSchema:[{name:'token',label:'Personal Access Token',type:'password',required:true},{name:'baseUrl',label:'Base URL',type:'string',default:'https://gitlab.com'}],
    actions:[
      {id:'create_issue',label:'Create Issue',fields:[{name:'projectId',label:'Project ID',type:'string',required:true},{name:'title',label:'Title',type:'string',required:true},{name:'description',label:'Description',type:'text'},{name:'labels',label:'Labels',type:'string'}]},
      {id:'create_mr',label:'Create Merge Request',fields:[{name:'projectId',label:'Project ID',type:'string',required:true},{name:'title',label:'Title',type:'string',required:true},{name:'sourceBranch',label:'Source Branch',type:'string',required:true},{name:'targetBranch',label:'Target Branch',type:'string',default:'main'}]},
    ]},
  // AI
  { type:'openai', label:'OpenAI', icon:'🤖', color:'#10A37F', category:'ai',
    credentialSchema:[{name:'apiKey',label:'API Key',type:'password',required:true}],
    actions:[
      {id:'chat_completion',label:'Chat Completion',fields:[{name:'model',label:'Model',type:'select',options:[{label:'GPT-4o',value:'gpt-4o'},{label:'GPT-4 Turbo',value:'gpt-4-turbo'},{label:'GPT-3.5 Turbo',value:'gpt-3.5-turbo'}],default:'gpt-4o'},{name:'systemPrompt',label:'System Prompt',type:'text'},{name:'userMessage',label:'User Message',type:'text',required:true},{name:'maxTokens',label:'Max Tokens',type:'number',default:1000},{name:'temperature',label:'Temperature',type:'number',default:0.7},{name:'responseFormat',label:'Response Format',type:'select',options:[{label:'Text',value:'text'},{label:'JSON',value:'json_object'}],default:'text'}]},
      {id:'embed_text',label:'Create Embedding',fields:[{name:'input',label:'Text',type:'expression',required:true},{name:'model',label:'Model',type:'select',options:[{label:'text-embedding-3-small',value:'text-embedding-3-small'},{label:'text-embedding-3-large',value:'text-embedding-3-large'}],default:'text-embedding-3-small'}]},
      {id:'generate_image',label:'Generate Image',fields:[{name:'prompt',label:'Prompt',type:'text',required:true},{name:'model',label:'Model',type:'select',options:[{label:'dall-e-3',value:'dall-e-3'},{label:'dall-e-2',value:'dall-e-2'}],default:'dall-e-3'},{name:'size',label:'Size',type:'select',options:[{label:'1024x1024',value:'1024x1024'},{label:'1792x1024',value:'1792x1024'}],default:'1024x1024'}]},
    ]},
  { type:'anthropic_ai', label:'Anthropic / Claude', icon:'⬡', color:'#D97706', category:'ai',
    credentialSchema:[{name:'apiKey',label:'API Key',type:'password',required:true}],
    actions:[
      {id:'message',label:'Send Message',fields:[{name:'model',label:'Model',type:'select',options:[{label:'Claude Sonnet 4',value:'claude-sonnet-4-5'},{label:'Claude Haiku',value:'claude-haiku-4-5-20251001'}],default:'claude-sonnet-4-5'},{name:'systemPrompt',label:'System Prompt',type:'text'},{name:'userMessage',label:'User Message',type:'text',required:true},{name:'maxTokens',label:'Max Tokens',type:'number',default:1000}]},
    ]},
  // DATABASE
  { type:'postgres', label:'PostgreSQL', icon:'🐘', color:'#336791', category:'database',
    credentialSchema:[{name:'host',label:'Host',type:'string',required:true},{name:'port',label:'Port',type:'string'},{name:'database',label:'Database',type:'string',required:true},{name:'user',label:'User',type:'string',required:true},{name:'password',label:'Password',type:'password',required:true},{name:'ssl',label:'SSL',type:'select',options:[{label:'Disable',value:'disable'},{label:'Require',value:'require'}]}],
    actions:[
      {id:'execute_query',label:'Execute Query',fields:[{name:'query',label:'SQL',type:'text',required:true},{name:'params',label:'Params (JSON array)',type:'json'}]},
      {id:'insert_row',label:'Insert Row',fields:[{name:'table',label:'Table',type:'string',required:true},{name:'data',label:'Data JSON',type:'json',required:true},{name:'returning',label:'Returning',type:'string',placeholder:'*'}]},
      {id:'update_rows',label:'Update Rows',fields:[{name:'table',label:'Table',type:'string',required:true},{name:'where',label:'WHERE clause',type:'string',required:true},{name:'data',label:'Data JSON',type:'json',required:true}]},
      {id:'select',label:'Select Rows',fields:[{name:'table',label:'Table',type:'string',required:true},{name:'where',label:'WHERE clause',type:'string'},{name:'columns',label:'Columns',type:'string',default:'*'},{name:'limit',label:'Limit',type:'number',default:10}]},
    ]},
  { type:'mysql', label:'MySQL', icon:'🐬', color:'#4479A1', category:'database',
    credentialSchema:[{name:'host',label:'Host',type:'string',required:true},{name:'database',label:'Database',type:'string',required:true},{name:'user',label:'User',type:'string',required:true},{name:'password',label:'Password',type:'password',required:true}],
    actions:[{id:'execute_query',label:'Execute Query',fields:[{name:'query',label:'SQL',type:'text',required:true},{name:'params',label:'Params',type:'json'}]}]},
  { type:'mongodb', label:'MongoDB', icon:'🍃', color:'#47A248', category:'database',
    credentialSchema:[{name:'connectionString',label:'Connection String',type:'password',required:true},{name:'database',label:'Database',type:'string',required:true}],
    actions:[
      {id:'find',label:'Find Documents',fields:[{name:'collection',label:'Collection',type:'string',required:true},{name:'filter',label:'Filter JSON',type:'json'},{name:'limit',label:'Limit',type:'number',default:10},{name:'sort',label:'Sort JSON',type:'json'}]},
      {id:'insert_one',label:'Insert Document',fields:[{name:'collection',label:'Collection',type:'string',required:true},{name:'document',label:'Document JSON',type:'json',required:true}]},
      {id:'update_one',label:'Update Document',fields:[{name:'collection',label:'Collection',type:'string',required:true},{name:'filter',label:'Filter JSON',type:'json',required:true},{name:'update',label:'Update JSON',type:'json',required:true}]},
      {id:'delete_one',label:'Delete Document',fields:[{name:'collection',label:'Collection',type:'string',required:true},{name:'filter',label:'Filter JSON',type:'json',required:true}]},
    ]},
  { type:'redis_node', label:'Redis', icon:'🔴', color:'#DC382D', category:'database',
    credentialSchema:[{name:'host',label:'Host',type:'string',required:true},{name:'port',label:'Port',type:'string'},{name:'password',label:'Password',type:'password'},{name:'db',label:'DB Index',type:'string',default:'0'}],
    actions:[
      {id:'get',label:'Get',fields:[{name:'key',label:'Key',type:'expression',required:true}]},
      {id:'set',label:'Set',fields:[{name:'key',label:'Key',type:'expression',required:true},{name:'value',label:'Value',type:'expression',required:true},{name:'ttl',label:'TTL (s)',type:'number'}]},
      {id:'del',label:'Delete',fields:[{name:'key',label:'Key',type:'expression',required:true}]},
      {id:'publish',label:'Publish',fields:[{name:'channel',label:'Channel',type:'string',required:true},{name:'message',label:'Message',type:'expression',required:true}]},
    ]},
  { type:'supabase', label:'Supabase', icon:'⚡', color:'#3ECF8E', category:'database',
    credentialSchema:[{name:'url',label:'Project URL',type:'string',required:true},{name:'serviceRoleKey',label:'Service Role Key',type:'password',required:true}],
    actions:[
      {id:'select',label:'Select',fields:[{name:'table',label:'Table',type:'string',required:true},{name:'select',label:'Columns',type:'string',default:'*'},{name:'filter',label:'Filter JSON',type:'json'},{name:'limit',label:'Limit',type:'number',default:10}]},
      {id:'insert',label:'Insert',fields:[{name:'table',label:'Table',type:'string',required:true},{name:'data',label:'Data JSON',type:'json',required:true}]},
      {id:'update',label:'Update',fields:[{name:'table',label:'Table',type:'string',required:true},{name:'data',label:'Data JSON',type:'json',required:true},{name:'filter',label:'Filter JSON',type:'json',required:true}]},
      {id:'rpc',label:'Call Function',fields:[{name:'fn',label:'Function Name',type:'string',required:true},{name:'params',label:'Params JSON',type:'json'}]},
    ]},
  // STORAGE
  { type:'aws_s3', label:'AWS S3', icon:'🪣', color:'#FF9900', category:'storage',
    credentialSchema:[{name:'accessKeyId',label:'Access Key ID',type:'string',required:true},{name:'secretAccessKey',label:'Secret Key',type:'password',required:true},{name:'region',label:'Region',type:'string',required:true,default:'us-east-1'}],
    actions:[
      {id:'upload',label:'Upload Object',fields:[{name:'bucket',label:'Bucket',type:'string',required:true},{name:'key',label:'Key',type:'string',required:true},{name:'body',label:'Body',type:'expression',required:true},{name:'contentType',label:'Content-Type',type:'string',default:'application/json'}]},
      {id:'get',label:'Get Object',fields:[{name:'bucket',label:'Bucket',type:'string',required:true},{name:'key',label:'Key',type:'string',required:true}]},
      {id:'list',label:'List Objects',fields:[{name:'bucket',label:'Bucket',type:'string',required:true},{name:'prefix',label:'Prefix',type:'string'},{name:'maxKeys',label:'Max Keys',type:'number',default:100}]},
      {id:'delete',label:'Delete Object',fields:[{name:'bucket',label:'Bucket',type:'string',required:true},{name:'key',label:'Key',type:'string',required:true}]},
    ]},
  // FINANCE / CRM
  { type:'stripe', label:'Stripe', icon:'💳', color:'#635BFF', category:'finance',
    credentialSchema:[{name:'secretKey',label:'Secret Key',type:'password',required:true}],
    actions:[
      {id:'create_customer',label:'Create Customer',fields:[{name:'email',label:'Email',type:'string',required:true},{name:'name',label:'Name',type:'string'},{name:'metadata',label:'Metadata JSON',type:'json'}]},
      {id:'create_payment_intent',label:'Create Payment Intent',fields:[{name:'amount',label:'Amount (cents)',type:'number',required:true},{name:'currency',label:'Currency',type:'string',default:'usd',required:true},{name:'customerId',label:'Customer ID',type:'string'}]},
      {id:'retrieve_customer',label:'Retrieve Customer',fields:[{name:'customerId',label:'Customer ID',type:'string',required:true}]},
      {id:'list_invoices',label:'List Invoices',fields:[{name:'customerId',label:'Customer ID',type:'string'},{name:'limit',label:'Limit',type:'number',default:10}]},
      {id:'create_webhook',label:'Create Webhook',fields:[{name:'url',label:'URL',type:'string',required:true},{name:'events',label:'Events (JSON array)',type:'json',required:true}]},
    ]},
  { type:'hubspot', label:'HubSpot', icon:'🧡', color:'#FF7A59', category:'crm',
    credentialSchema:[{name:'privateAppToken',label:'Private App Token',type:'password',required:true}],
    actions:[
      {id:'create_contact',label:'Create Contact',fields:[{name:'email',label:'Email',type:'string',required:true},{name:'firstName',label:'First Name',type:'string'},{name:'lastName',label:'Last Name',type:'string'},{name:'phone',label:'Phone',type:'string'},{name:'company',label:'Company',type:'string'}]},
      {id:'search_contacts',label:'Search Contacts',fields:[{name:'query',label:'Query',type:'string',required:true},{name:'limit',label:'Limit',type:'number',default:10}]},
      {id:'create_deal',label:'Create Deal',fields:[{name:'dealName',label:'Deal Name',type:'string',required:true},{name:'amount',label:'Amount',type:'number'},{name:'stage',label:'Stage',type:'string'},{name:'contactId',label:'Contact ID',type:'string'}]},
      {id:'update_contact',label:'Update Contact',fields:[{name:'contactId',label:'Contact ID',type:'string',required:true},{name:'properties',label:'Properties JSON',type:'json',required:true}]},
    ]},
  { type:'salesforce', label:'Salesforce', icon:'☁️', color:'#00A1E0', category:'crm',
    credentialSchema:[{name:'instanceUrl',label:'Instance URL',type:'string',required:true},{name:'accessToken',label:'Access Token',type:'password',required:true}],
    actions:[
      {id:'create_record',label:'Create Record',fields:[{name:'objectType',label:'Object Type',type:'string',required:true,placeholder:'Lead, Account, Opportunity...'},{name:'data',label:'Data JSON',type:'json',required:true}]},
      {id:'query',label:'SOQL Query',fields:[{name:'soql',label:'SOQL',type:'text',required:true,placeholder:'SELECT Id, Name FROM Account WHERE ...'},{name:'maxRecords',label:'Max',type:'number',default:10}]},
      {id:'update_record',label:'Update Record',fields:[{name:'objectType',label:'Object Type',type:'string',required:true},{name:'recordId',label:'Record ID',type:'string',required:true},{name:'data',label:'Data JSON',type:'json',required:true}]},
    ]},
  { type:'shopify', label:'Shopify', icon:'🛍️', color:'#96BF48', category:'crm',
    credentialSchema:[{name:'shop',label:'Shop Domain',type:'string',required:true},{name:'accessToken',label:'Access Token',type:'password',required:true}],
    actions:[
      {id:'get_products',label:'Get Products',fields:[{name:'limit',label:'Limit',type:'number',default:10},{name:'status',label:'Status',type:'select',options:[{label:'Active',value:'active'},{label:'Draft',value:'draft'}]}]},
      {id:'create_order',label:'Create Order',fields:[{name:'lineItems',label:'Line Items JSON',type:'json',required:true},{name:'customer',label:'Customer JSON',type:'json'}]},
      {id:'get_order',label:'Get Order',fields:[{name:'orderId',label:'Order ID',type:'string',required:true}]},
    ]},
  // SOCIAL
  { type:'twitter', label:'X (Twitter)', icon:'𝕏', color:'#000000', category:'social',
    credentialSchema:[{name:'bearerToken',label:'Bearer Token',type:'password',required:true},{name:'apiKey',label:'API Key',type:'string'},{name:'apiSecret',label:'API Secret',type:'password'},{name:'accessToken',label:'Access Token',type:'password'},{name:'accessTokenSecret',label:'Access Token Secret',type:'password'}],
    actions:[
      {id:'create_tweet',label:'Create Tweet',fields:[{name:'text',label:'Text',type:'text',required:true}]},
      {id:'search_tweets',label:'Search Tweets',fields:[{name:'query',label:'Query',type:'string',required:true},{name:'maxResults',label:'Max',type:'number',default:10}]},
    ]},
  { type:'rss_feed', label:'RSS Feed', icon:'📡', color:'#EE802F', category:'social',
    credentialSchema:[],
    actions:[{id:'read_feed',label:'Read Feed',fields:[{name:'url',label:'Feed URL',type:'string',required:true},{name:'limit',label:'Max Items',type:'number',default:10}]}]},
  { type:'typeform', label:'Typeform', icon:'📋', color:'#262627', category:'social',
    credentialSchema:[{name:'apiToken',label:'Personal Token',type:'password',required:true}],
    actions:[
      {id:'get_responses',label:'Get Responses',fields:[{name:'formId',label:'Form ID',type:'string',required:true},{name:'pageSize',label:'Page Size',type:'number',default:10}]},
      {id:'list_forms',label:'List Forms',fields:[]},
    ]},
  { type:'calendly', label:'Calendly', icon:'📅', color:'#006BFF', category:'social',
    credentialSchema:[{name:'personalToken',label:'Personal Token',type:'password',required:true}],
    actions:[
      {id:'list_events',label:'List Events',fields:[{name:'userUri',label:'User URI',type:'string',required:true},{name:'minStartTime',label:'Min Start Time',type:'string'},{name:'maxStartTime',label:'Max Start Time',type:'string'}]},
      {id:'get_event',label:'Get Event',fields:[{name:'eventUri',label:'Event URI',type:'string',required:true}]},
    ]},
];

export const CONNECTOR_MAP = new Map(CONNECTOR_REGISTRY.map((c) => [c.type, c]));
export const getConnector = (type: string) => CONNECTOR_MAP.get(type as import('../types/workflow').ConnectorNodeType);

export const CONNECTOR_CATEGORIES = [
  {id:'communication',label:'Communication',icon:'💬'},
  {id:'productivity',label:'Productivity',icon:'📋'},
  {id:'developer',label:'Developer',icon:'⚙️'},
  {id:'ai',label:'AI & ML',icon:'🤖'},
  {id:'database',label:'Database',icon:'🗄️'},
  {id:'storage',label:'Storage',icon:'📦'},
  {id:'finance',label:'Finance',icon:'💳'},
  {id:'crm',label:'CRM & Sales',icon:'🤝'},
  {id:'social',label:'Social',icon:'📢'},
];
