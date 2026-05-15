export default typeof definePageConfig === 'function'
  ? definePageConfig({ navigationBarTitleText: '拍照录入' })
  : { navigationBarTitleText: '拍照录入' }
