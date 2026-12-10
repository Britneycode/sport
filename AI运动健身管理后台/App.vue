<script>
  import { mapActions, mapMutations } from 'vuex';
  import config from '@/admin.config.js';
  import { version } from './package.json';
  import { uniAdminCacheKey } from './store/constants.js';
  import uploadFileForExtStorage from '@/js_sdk/ext-storage/uploadFileForExtStorage.js';
  import { initEmbed } from '@/js_sdk/uni-admin/embed.js';
  export default {
    created() {
      this.clear = undefined;
    },
    methods: {
      ...mapMutations('app', ['SET_THEME']),
      ...mapActions({
        init: 'app/init',
      }),
      clearPlatform() {
        const keysOfPlatform = uni.getStorageInfoSync().keys.filter((key) => key.indexOf('platform') > -1);
        keysOfPlatform.length && keysOfPlatform.forEach((key) => uni.removeStorageSync(key));
      },
    },
    onPageNotFound(msg) {
      uni.redirectTo({
        url: config.error.url,
      });
    },
    onLaunch: function () {
      // #ifdef H5
      initEmbed();
      console.log(
        `%c uni-admin %c v${version} `,
        'background:#18181b ; padding: 1px; border-radius: 3px 0 0 3px;  color: #fff',
        'background:#0f766e ;padding: 1px; border-radius: 0 3px 3px 0;  color: #fff; font-weight: bold;'
      );
      // #endif
      console.log('App Launch');
      if (this.$uniIdPagesStore.store.hasLogin) {
        this.init();
      }

      // 登录成功回调
      uni.$on('uni-id-pages-login-success', () => {
        this.init();
      });

      // theme
      this.SET_THEME(uni.getStorageSync(uniAdminCacheKey.theme) || 'default');

      // 设置 uniCloud.uploadFile 默认上传的云存储供应商
      uploadFileForExtStorage.init({
        provider: 'unicloud',
        domain: 'cdn.example.com',
        fileID2fileURL: true,
        uploadFileOptions: async (event) => {
          const uniCloudStorageExtCo = uniCloud.importObject('ext-storage-co');
          return await uniCloudStorageExtCo.getUploadFileOptions(event);
        },
      });
    },
    onShow: function () {
      console.log('App Show');
      this.clear = setInterval(() => this.clearPlatform(), 15 * 60 * 1000);
    },
    onHide: function () {
      console.log('App Hide');
      this.clear && clearInterval(this.clear);
    },
  };
</script>

<style lang="scss">
  @import '@/common/uni.css';
  @import '@/common/uni-icons.css';
  @import '@/common/admin-icons.css';
  @import '@/common/theme.scss';
  @import '@/common/admin-design.scss';
</style>
