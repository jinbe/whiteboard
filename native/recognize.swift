import Foundation
import Vision
import AppKit

struct Line: Codable { let text: String; let confidence: Float; let x: CGFloat; let y: CGFloat; let width: CGFloat; let height: CGFloat }
do {
    guard CommandLine.arguments.count > 1 else { throw NSError(domain: "Whiteboard", code: 1, userInfo: [NSLocalizedDescriptionKey: "An image path is required."]) }
    let url = URL(fileURLWithPath: CommandLine.arguments[1])
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = true
    request.recognitionLanguages = ["en-US"]
    request.minimumTextHeight = 0.01
    try VNImageRequestHandler(url: url, options: [:]).perform([request])
    let lines: [Line] = (request.results ?? []).compactMap { observation in
        guard let result = observation.topCandidates(1).first else { return nil }
        let box = observation.boundingBox
        return Line(text: result.string, confidence: result.confidence, x: box.minX, y: 1 - box.maxY, width: box.width, height: box.height)
    }.sorted { a, b in abs(a.y - b.y) < 0.02 ? a.x < b.x : a.y < b.y }
    let data = try JSONEncoder().encode(lines)
    print(String(data: data, encoding: .utf8)!)
} catch {
    fputs("\(error.localizedDescription)\n", stderr)
    exit(1)
}
