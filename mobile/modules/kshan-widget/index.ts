import { requireNativeModule } from "expo";

export type KshanWidgetNative = {
  setToday(json: string): void;
};

export default requireNativeModule<KshanWidgetNative>("KshanWidget");
