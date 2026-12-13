import ExpoModulesCore
import WidgetKit

public class KshanWidgetModule: Module {
  public func definition() -> ModuleDefinition {
    Name("KshanWidget")

    Function("setToday") { (json: String) in
      let defaults = UserDefaults(suiteName: "group.com.kshan.journal")
      defaults?.set(json, forKey: "today")
      if #available(iOS 14.0, *) {
        WidgetCenter.shared.reloadAllTimelines()
      }
    }
  }
}
