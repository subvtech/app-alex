<template>
  <NuxtLayout>
    <NuxtLoadingIndicator />
    <NuxtPage />
    <Toaster position="top-center" />
  </NuxtLayout>

  <div vw class="enabled">
    <div vw-access-button class="active"></div>
    <div vw-plugin-wrapper>
      <div class="vw-plugin-top-wrapper"></div>
    </div>
  </div>
</template>

<style lang="scss">
@use 'config/scss/index.scss';
.page-enter-active,
.page-leave-active {
  transition: all 0.1s;
}
.page-enter-from,
.page-leave-to {
  opacity: 0;
}
</style>
