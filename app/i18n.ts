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
