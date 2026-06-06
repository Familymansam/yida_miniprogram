export default typeof definePageConfig === 'function'
  ? definePageConfig({ navigationBarTitleText: '添加衣物', navigationBarBackgroundColor: '#ffffff', navigationBarTextStyle: 'black' })
  : { navigationBarTitleText: '添加衣物', navigationBarBackgroundColor: '#ffffff', navigationBarTextStyle: 'black' }
