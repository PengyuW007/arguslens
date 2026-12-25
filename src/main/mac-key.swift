// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import CryptoKit
import Foundation
import Security

// The wrapped representation can only be restored on the originating Mac.
// Use pipes so even the wrapped key is absent from process arguments and logs.
struct Request: Decodable {
    let operation: String
    let handle: Data?
    let digest: Data?
}

do {
    guard SecureEnclave.isAvailable else { exit(1) }
    let request = try JSONDecoder().decode(Request.self, from: FileHandle.standardInput.readDataToEndOfFile())
    let response: [String: Data]
    switch request.operation {
    case "create":
        guard let access = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleWhenUnlockedThisDeviceOnly,
                                                          .privateKeyUsage, nil) else { exit(1) }
        let key = try SecureEnclave.P256.Signing.PrivateKey(accessControl: access)
        response = ["handle": key.dataRepresentation, "publicKey": key.publicKey.derRepresentation]
    case "sign":
        guard let handle = request.handle, let digest = request.digest, digest.count == 32 else { exit(1) }
        let key = try SecureEnclave.P256.Signing.PrivateKey(dataRepresentation: handle)
        response = ["signature": try key.signature(for: digest).rawRepresentation]
    default:
        exit(1)
    }
    FileHandle.standardOutput.write(try JSONEncoder().encode(response))
} catch {
    exit(1)
}
