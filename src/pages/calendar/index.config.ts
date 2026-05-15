export default typeof definePageConfig === 'function'
  ? definePageConfig({ navigationBarTitleText: 'OOTD日历' })
  : { navigationBarTitleText: 'OOTD日历' }
