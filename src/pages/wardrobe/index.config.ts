export default typeof definePageConfig === 'function'
  ? definePageConfig({ navigationBarTitleText: '我的衣橱' })
  : { navigationBarTitleText: '我的衣橱' }
