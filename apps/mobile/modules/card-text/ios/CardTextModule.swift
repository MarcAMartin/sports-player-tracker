import ExpoModulesCore
import UIKit
import Vision

/// Reads the text on a photo of a sports card with Apple's on-device Vision text recognizer.
/// The photo never leaves the phone, and it is deleted as soon as it has been read.
public class CardTextModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CardText")

    Function("isAvailable") { () -> Bool in
      true
    }

    /// `uri`: a file:// photo. `region`: the card outline, as 0–1 fractions of the photo from the top left.
    AsyncFunction("recognize") { (uri: String, region: [String: Double]?, deleteAfter: Bool, promise: Promise) in
      DispatchQueue.global(qos: .userInitiated).async {
        let url = URL(string: uri) ?? URL(fileURLWithPath: uri)
        defer {
          if deleteAfter { try? FileManager.default.removeItem(at: url) }
        }
        guard let image = UIImage(contentsOfFile: url.path), let cgImage = image.cgImage else {
          promise.reject("E_CARD_IMAGE", "Couldn't open the picture")
          return
        }
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        // Names aren't dictionary words: correction turns "Wembanyama" into something else.
        request.usesLanguageCorrection = false
        request.minimumTextHeight = 0.015
        if let r = region, let x = r["x"], let y = r["y"], let w = r["width"], let h = r["height"] {
          // Vision's origin is the bottom left.
          let rect = CGRect(x: x, y: 1 - y - h, width: w, height: h)
            .intersection(CGRect(x: 0, y: 0, width: 1, height: 1))
          if !rect.isNull && rect.width > 0.05 && rect.height > 0.05 { request.regionOfInterest = rect }
        }
        let handler = VNImageRequestHandler(cgImage: cgImage, orientation: CGImagePropertyOrientation(image.imageOrientation))
        do {
          try handler.perform([request])
        } catch {
          promise.reject("E_CARD_TEXT", error.localizedDescription)
          return
        }
        // Boxes are relative to the region of interest.
        let lines: [[String: Any]] = (request.results ?? []).compactMap { observation in
          guard let best = observation.topCandidates(1).first else { return nil }
          let box = observation.boundingBox
          return [
            "text": best.string,
            "confidence": Double(best.confidence),
            "height": Double(box.height),
            "top": Double(1 - box.maxY),
          ]
        }
        promise.resolve(lines)
      }
    }
  }
}

extension CGImagePropertyOrientation {
  init(_ orientation: UIImage.Orientation) {
    switch orientation {
    case .up: self = .up
    case .down: self = .down
    case .left: self = .left
    case .right: self = .right
    case .upMirrored: self = .upMirrored
    case .downMirrored: self = .downMirrored
    case .leftMirrored: self = .leftMirrored
    case .rightMirrored: self = .rightMirrored
    @unknown default: self = .up
    }
  }
}
