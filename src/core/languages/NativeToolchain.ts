/**
 * /core/languages/NativeToolchain.ts — Real Rust (wasm32-unknown-unknown) & C++ (clang/emcc wasm32)
 * Build manifests, C ABI headers, and GitHub Actions Wasm build steps for export & native builds.
 */

export class NativeToolchain {
  public static getRustCargoToml(crateName: string): string {
    const clean = crateName.replace(/[^a-z0-9_]/gi, '_').toLowerCase() || 'xo_game_wasm';
    return `[package]
name = "${clean}"
version = "0.1.0"
edition = "2021"

[lib]
crate-type = ["cdylib"]

[profile.release]
opt-level = "z"
lto = true
panic = "abort"
`;
  }

  public static getRustBuildWorkflowStep(): string {
    return `      - name: Setup Rust wasm32-unknown-unknown
        uses: dtolnay/rust-toolchain@stable
        with:
          targets: wasm32-unknown-unknown
      - name: Compile Rust Wasm Game Core
        run: |
          cd native-rust
          cargo build --target wasm32-unknown-unknown --release
          cp target/wasm32-unknown-unknown/release/*.wasm ../public/game.wasm`;
  }

  public static getCppHeader(): string {
    return `#pragma once
#include <stdint.h>

// Zero-Copy Shared Memory ABI between C++ Wasm and XO Origin Graphics Core
struct XOInputState {
  float move_x;
  float move_y;
  float action_a;
  float action_b;
  float just_a;
  float just_b;
  float viewport_w;
  float viewport_h;
  float elapsed_sec;
  float frame_count;
  float reserved[6];
};

struct XOCmdSlot {
  float op;
  float f1, f2, f3, f4, f5, f6;
  float r, g, b, a;
  float glow, extra1, extra2, extra3;
  float pad;
};

extern "C" {
  void xo_init();
  void xo_update(float dt);
  uintptr_t xo_input_ptr();
  uintptr_t xo_cmd_ptr();
  int32_t xo_cmd_count();
}
`;
  }

  public static getCppCMakeLists(projectName: string): string {
    const clean = projectName.replace(/[^a-z0-9_]/gi, '_').toLowerCase() || 'xo_cpp_game';
    return `cmake_minimum_required(VERSION 3.16)
project(${clean} LANGUAGES CXX)
set(CMAKE_CXX_STANDARD 20)

add_executable(${clean} src/game.cpp)
set_target_properties(${clean} PROPERTIES SUFFIX ".wasm")
target_link_options(${clean} PRIVATE
  "-Wl,--no-entry"
  "-Wl,--export=xo_init"
  "-Wl,--export=xo_update"
  "-Wl,--export=xo_input_ptr"
  "-Wl,--export=xo_cmd_ptr"
  "-Wl,--export=xo_cmd_count"
)
`;
  }

  public static getCppBuildWorkflowStep(): string {
    return `      - name: Compile C++ to Wasm (clang wasm32)
        run: |
          clang++ --target=wasm32 -O3 -std=c++20 -nostdlib \\
            -Wl,--no-entry -Wl,--export-all -Wl,--initial-memory=1048576 \\
            -o public/game.wasm native-cpp/src/game.cpp`;
  }
}
