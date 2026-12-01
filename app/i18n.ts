import i18next from 'i18next'
import { initReactI18next } from 'react-i18next'

const labels = {
  dashboard: ['Overview','ภาพรวม'], departments: ['Departments','แผนก'], members: ['Users','ผู้ใช้'],
  'master-data': ['Master data','ข้อมูลหลัก'], audit: ['Audit log','ประวัติการเปลี่ยนแปลง'],
  notifications: ['Notifications','การแจ้งเตือน'], welcome: ['Your demo workspace is ready.','พื้นที่ทดลองพร้อมใช้งานแล้ว'],
  portfolio: ['Portfolio','พอร์ตโฟลิโอ'], role: ['Demo role','บทบาททดลอง'], admin: ['Admin','ผู้ดูแล'],
  manager: ['Manager','ผู้จัดการ'], staff: ['Staff','พนักงาน'], viewer: ['Viewer','ผู้ดูข้อมูล'],
  loading: ['Loading…','กำลังโหลด…'], empty: ['No records','ไม่มีข้อมูล'], retry: ['Try again','ลองอีกครั้ง'],
  name: ['Name','ชื่อ'], search: ['Search by name','ค้นหาด้วยชื่อ'], create: ['Create','สร้าง'],
  edit: ['Edit','แก้ไข'], delete: ['Delete','ลบ'], save: ['Save','บันทึก'], view: ['View','ดูรายละเอียด'],
  previous: ['Previous','ก่อนหน้า'], next: ['Next','ถัดไป'], actions: ['Actions','จัดการ'],
  reset: ['Reset demo data','คืนค่าข้อมูลทดลอง'], confirmReset: ['Reset this workspace to sample data?','คืนค่าพื้นที่นี้เป็นข้อมูลตัวอย่างหรือไม่'],
  confirmDelete: ['Delete this record?','ลบรายการนี้หรือไม่'], read: ['Mark as read','ทำเครื่องหมายว่าอ่านแล้ว'],
  department_id: ['Department','แผนก'], none: ['None','ไม่มี'], version: ['Version','เวอร์ชัน'],
  create_record: ['Create record','สร้างรายการ'], edit_record: ['Edit record','แก้ไขรายการ'],
  navigation: ['Toggle navigation','เปิดหรือปิดเมนู'], demo: ['Demo workspace','พื้นที่ทดลอง'],
  error: ['Something went wrong.','เกิดข้อผิดพลาด'], invalid_input: ['Check the supplied values.','ตรวจสอบข้อมูลที่กรอก'],
  stale_record: ['This record has changed. Reload and try again.','รายการถูกแก้ไขแล้ว กรุณาโหลดใหม่'],
  constraint_conflict: ['The record conflicts with existing data.','ข้อมูลขัดแย้งกับรายการที่มีอยู่'],
  rate_limited: ['Too many requests. Try again in a minute.','มีคำขอมากเกินไป ลองใหม่ในหนึ่งนาที'],
  forbidden: ['This role has no permission for that action.','บทบาทนี้ไม่มีสิทธิ์ดำเนินการ'],
  'finance-payments': ['Payment records','ข้อมูลการชำระเงิน'], paid_on: ['Payment date','วันที่ชำระเงิน'],
  finance: ['Financial management','การเงิน'], transactions: ['Transactions','รายการทางการเงิน'],
  accounts: ['Accounts','บัญชี'], categories: ['Categories','หมวดหมู่'], budgets: ['Budgets','งบประมาณ'],
  'finance-transactions': ['Financial transactions','รายการทางการเงิน'],
  'finance-budgets': ['Budgets','งบประมาณ'], 'finance/accounts': ['Accounts','บัญชี'], 'finance/categories': ['Categories','หมวดหมู่'],
  monthly_finance: ['Posted income and expenses','รายรับรายจ่ายที่ลงบัญชีแล้ว'], period: ['Period','งวด'],
  income: ['Income','รายรับ'], expense: ['Expense','รายจ่าย'], amount_minor: ['Amount (THB)','จำนวนเงิน (บาท)'],
  memo: ['Description','รายละเอียด'], source_id: ['Source account','บัญชีต้นทาง'], destination_id: ['Destination account','บัญชีปลายทาง'],
  category_id: ['Category','หมวดหมู่'], accounting_date: ['Accounting date','วันที่ลงบัญชี'],
  payment_reference: ['Payment reference','เลขอ้างอิงการชำระเงิน'], state: ['Status','สถานะ'], all_states: ['All statuses','ทุกสถานะ'],
  draft: ['Draft','ฉบับร่าง'], submitted: ['Submitted','ส่งแล้ว'], approved: ['Approved','อนุมัติแล้ว'], posted: ['Posted','ลงบัญชีแล้ว'],
  submit: ['Submit','ส่งอนุมัติ'], approve: ['Approve','อนุมัติ'], post: ['Post','ลงบัญชี'], reverse: ['Reverse','กลับรายการ'],
  original_transaction: ['Original transaction','รายการต้นฉบับ'], budget_limit: ['Budget limit (THB)','วงเงินงบประมาณ (บาท)'],
  spent: ['Posted spending','ยอดใช้จ่ายที่ลงบัญชีแล้ว'], cancel: ['Cancel','ยกเลิก'],
  export_csv: ['Export CSV','ส่งออก CSV'], import_csv: ['Import CSV (up to 9 rows)','นำเข้า CSV (สูงสุด 9 รายการ)'],
  upload: ['Upload','อัปโหลด'], invalid_csv: ['Check the CSV columns and values.','ตรวจสอบคอลัมน์และค่าใน CSV'],
  quota_exceeded: ['The workspace record limit was reached.','ข้อมูลในพื้นที่ทดลองเต็มแล้ว'],
  finance_entry_help: ['For income, select a destination and category. For expenses, select a source and category. For transfers, select both accounts and leave the category empty.','รายรับให้เลือกบัญชีปลายทางและหมวดหมู่ รายจ่ายให้เลือกบัญชีต้นทางและหมวดหมู่ การโอนให้เลือกทั้งสองบัญชีและเว้นหมวดหมู่'],
  saved: ['Changes saved','บันทึกการเปลี่ยนแปลงแล้ว'], not_found: ['Page or record not found','ไม่พบหน้าหรือรายการ'],
} as const
const translations = (column: 0 | 1) => Object.fromEntries(Object.entries(labels).map(([key, values]) => [key, values[column]]))
void i18next.use(initReactI18next).init({
  lng: localStorage.getItem('suite-language') === 'en' ? 'en' : 'th',
  fallbackLng: 'en',
  resources: { en: { translation: translations(0) }, th: { translation: translations(1) } },
})
i18next.on('languageChanged', language => {
  document.documentElement.lang = language
  localStorage.setItem('suite-language', language)
})
document.documentElement.lang = i18next.language || 'th'
